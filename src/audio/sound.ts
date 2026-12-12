import { effect, type SoundId } from './effects'
import { playStep, type Intensity } from './music'
import { Bus, instruments } from './synth'
export type { SoundId } from './effects'
export type { Intensity } from './music'

type Scene = 'home' | 'play' | 'pause' | 'result' | 'hidden'
const tempo: Record<Intensity, number> = { normal: 120, boss: 132, fever: 144 }
const cooldown: Partial<Record<SoundId, number>> = { coin: 0.034, quack: 0.125, warning: 0.46, boss: 0.8 }

function createMixer(ctx: AudioContext) {
  const bank = instruments(ctx)
  // Leave ordinary transients untouched and round off coincident loud peaks.
  const guard = ctx.createWaveShaper()
  guard.curve = Float32Array.from({ length: 513 }, (_, i) => {
    const x = i / 256 - 1
    return Math.abs(x) <= 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((Math.abs(x) - 0.7) * 4))
  })
  guard.connect(ctx.destination)
  const fx = new Bus(ctx, bank, guard, 0.074)
  const music = new Bus(ctx, bank, guard, 0.183)
  const wash = ctx.createGain(),
    filter = ctx.createBiquadFilter()
  wash.gain.value = 0
  filter.type = 'lowpass'
  filter.connect(wash).connect(fx.output)
  let water: AudioBufferSourceNode | undefined
  let previous = -1
  function motion(speed: number, boosting: boolean, immediate = false) {
    // Quantize small frame-to-frame changes instead of queuing automation
    // every animation frame. Only keep a noise source alive during a run.
    const force = Math.round(speed * 24) / 24 + (boosting ? 0.8 : 0)
    if (force === previous && !immediate) return
    previous = force
    const now = ctx.currentTime
    if (force && !water) {
      water = ctx.createBufferSource()
      water.buffer = bank.noise
      water.loop = true
      water.connect(filter)
      water.start()
    } else if (!force && water) {
      water.stop(immediate ? now : now + 0.128)
      water = undefined
    }
    filter.frequency.setTargetAtTime(520 + 1730 * force, now, 0.072)
    if (immediate) wash.gain.setValueAtTime(0, now)
    else wash.gain.setTargetAtTime(force ? 0.012 + 0.024 * force : 0, now, force ? 0.072 : 0.022)
  }
  return { ctx, fx, music, motion }
}

/** Gesture-unlocked, entirely local audio. No resources exist before unlock(). */
export class Sound {
  private mixer?: ReturnType<typeof createMixer>
  private touched = false
  private destroyed = false
  private suspended = false
  private mode: Scene = 'home'
  private soundOn = true
  private musicOn = true
  private speed = 0
  private boosting = false
  private intensity: Intensity = 'normal'
  private timer?: number
  private tick = 0
  private nextBeat = 0
  private bpm = 107
  private take = 0
  private lastPlayed: Partial<Record<SoundId, number>> = {}

  /** Call synchronously on pointerdown / keydown, including after tab switches. */
  unlock() {
    if (this.destroyed || this.mode === 'hidden' || typeof window === 'undefined') return
    this.touched = true
    if (!this.soundOn && !this.musicOn) return
    if (this.mixer?.ctx.state === 'running') return
    let ctx = this.mixer?.ctx
    try {
      if (!ctx) {
        const Audio =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Audio) return
        ctx = new Audio()
      }
      if (ctx.state !== 'running') void ctx.resume()?.catch(() => {})
      // Older iOS WebViews require a buffer to start inside the gesture.
      const prime = ctx.createBufferSource()
      prime.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
      prime.connect(ctx.destination)
      prime.start()
      if (!this.mixer) {
        this.mixer = createMixer(ctx)
        ctx.onstatechange = () => this.schedule()
        this.sync(true)
      }
    } catch {
      // A restricted WebView may expose AudioContext but reject its use.
      if (this.mixer) this.destroyMixer()
      else if (ctx && ctx.state !== 'closed') void ctx.close()?.catch(() => {})
    }
  }

  setSound(enabled: boolean) {
    if (enabled === this.soundOn) return
    this.soundOn = enabled
    this.sync()
  }

  setMusic(enabled: boolean) {
    if (enabled === this.musicOn) return
    this.musicOn = enabled
    this.sync()
  }

  scene(mode: Scene) {
    if (this.mode === mode) return
    this.mode = mode
    // A retry gets a fresh four-bar phrase. Pausing preserves the current bar.
    if (mode === 'result') this.tick = (Math.ceil(this.tick / 64) * 64) % 512
    if (mode === 'result' || mode === 'home') {
      this.speed = 0
      this.boosting = false
      this.intensity = 'normal'
      this.lastPlayed = {}
    }
    this.sync()
  }

  setMotion(speed01: number, boosting: boolean) {
    this.speed = Math.min(1, Math.max(0, speed01 || 0))
    this.boosting = boosting
    if (this.mode === 'play' && this.soundOn) this.mixer?.motion(this.speed, this.boosting)
  }

  /** Safe to update every frame. Changes use the existing musical clock. */
  setIntensity(mode: Intensity) {
    this.intensity = mode
  }

  play(id: SoundId, value = 1) {
    if (!this.soundOn || !this.mixer || this.mode === 'hidden') return
    const { ctx, fx } = this.mixer
    const now = ctx.currentTime
    // A stack of pickups or simultaneous collisions should make one accent.
    const gap = cooldown[id] ?? 0.052
    if (now - (this.lastPlayed[id] ?? -1) < gap) return
    this.lastPlayed[id] = now
    // Pausing fades already scheduled gameplay cues. A subsequent menu
    // gesture can still sound its tap or bank an endless run.
    if (this.mode === 'pause') fx.fade(1)
    effect(fx, id, now + 0.005, Number.isFinite(value) ? value : 1, this.take)
    if (id === 'quack') this.take++
  }

  private get playingMusic() {
    return this.musicOn && (this.mode === 'home' || this.mode === 'play')
  }

  private sync(first = false) {
    if (!this.mixer) {
      if (this.touched && (this.soundOn || this.musicOn)) this.unlock()
      return
    }
    const { ctx, fx, music, motion } = this.mixer
    const sleep = this.mode === 'hidden' || (!this.soundOn && !this.musicOn)
    fx.fade(!sleep && this.soundOn && this.mode !== 'pause' ? 1 : 0, first || sleep)
    music.fade(this.playingMusic ? (this.mode === 'play' ? 0.75 : 0.82) : 0, first || sleep)
    if (this.mode === 'play' && this.soundOn) motion(this.speed, this.boosting)
    else motion(0, false, sleep)
    if (sleep !== this.suspended) {
      this.suspended = sleep
      if (sleep) {
        this.lastPlayed = {}
        void ctx.suspend()?.catch(() => {})
      } else void ctx.resume()?.catch(() => {})
    }
    this.schedule()
  }

  private schedule() {
    if (this.playingMusic && this.mixer?.ctx.state === 'running') {
      if (this.timer !== undefined) return
      this.nextBeat = this.mixer.ctx.currentTime + 0.024
      this.tick = Math.ceil(this.tick / 4) * 4
      this.advance()
      this.timer = window.setInterval(this.advance, 60)
    } else if (this.timer !== undefined) {
      window.clearInterval(this.timer)
      this.timer = undefined
    }
  }

  // Look ahead beyond a slow render frame. A longer stall re-anchors the
  // phrase to the clock rather than playing all missed notes simultaneously.
  private advance = () => {
    if (!this.mixer || !this.playingMusic) return
    const { ctx, music } = this.mixer
    const now = ctx.currentTime
    const racing = this.mode === 'play'
    const target = racing ? tempo[this.intensity] : 107
    this.nextBeat = Math.max(this.nextBeat, now + 0.008)
    while (this.nextBeat < now + 0.21) {
      this.bpm += (target - this.bpm) * 0.13
      playStep(music, this.nextBeat, this.tick, racing, racing && this.boosting, this.intensity)
      this.nextBeat += 15 / this.bpm
      this.tick = (this.tick + 1) % 512
    }
  }

  private destroyMixer() {
    const mixer = this.mixer
    this.mixer = undefined
    this.schedule()
    if (mixer) {
      mixer.ctx.onstatechange = null
      if (mixer.ctx.state !== 'closed') {
        mixer.fx.fade(0, true)
        mixer.music.fade(0, true)
        void mixer.ctx.close()?.catch(() => {})
      }
    }
  }

  destroy() {
    this.destroyed = true
    this.destroyMixer()
  }
}
