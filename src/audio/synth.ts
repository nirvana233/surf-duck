export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// A duck's short reed-like call. Two resonances give the vowel its
// character even on a phone speaker. Generate it once, then vary playback rate.
function makeQuack(ctx: BaseAudioContext, air: Float32Array) {
  const rate = 16000
  const buffer = ctx.createBuffer(1, Math.ceil(0.21 * rate), rate)
  const data = buffer.getChannelData(0)
  const tau = 2 * Math.PI
  let phase = 0,
    breath = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    const open = 1 - Math.max(0, 1 - t / 0.035) ** 2
    const close = Math.max(0, (t - 0.04) / 0.17)
    const pitch = 260 + 172 * open - 191 * close + 8 * Math.sin(173 * t) + 5 * Math.sin(307 * t)
    phase = (phase + (tau * pitch) / rate) % tau
    const vowel = 820 + 400 * open - 370 * close
    const nasal = Math.sin((phase * vowel) / pitch) * Math.exp(-0.55 * phase)
    const rasp = Math.sin((phase * 2220) / pitch) * Math.exp(-0.92 * phase)
    breath = 0.65 * breath + 0.35 * air[i]
    const reed = 0.29 * Math.sin(phase) + 0.18 * Math.sin(2 * phase) + 0.88 * nasal + 0.5 * rasp
    const pressure = Math.min(1, t / 0.012) * (1 - close ** 1.55)
    data[i] = 0.81 * Math.tanh(pressure * (reed + breath * (0.1 + 0.46 * (1 - open))))
  }
  return buffer
}

// Immutable shared samples and band-limited instrument waveforms. An isolated
// noise seed keeps the sound engine independent of gameplay randomness.
export function instruments(ctx: BaseAudioContext) {
  const noise = ctx.createBuffer(1, 30000, 24000)
  const air = noise.getChannelData(0)
  let seed = 913
  for (let i = 0; i < air.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    air[i] = seed / 2147483648
  }
  const wave = (...partials: number[]) =>
    ctx.createPeriodicWave(new Float32Array(partials.length + 1), new Float32Array([0, ...partials]))
  return {
    noise,
    quack: makeQuack(ctx, air),
    waves: {
      pan: wave(1, 0.31, 0.09, 0.12, 0.03),
      pluck: wave(1, 0.48, 0.28, 0.15, 0.14, 0.07, 0.04),
      bass: wave(1, 0.62, 0.36, 0.19, 0.08),
      bell: wave(1, 0.19, 0.015, 0.09),
      brass: wave(1, 0.44, 0.34, 0.17, 0.06, 0.06),
    },
  }
}

type Bank = ReturnType<typeof instruments>
type Tone = keyof Bank['waves'] | 'sine' | 'triangle'
type Shape = {
  to?: number
  slide?: number
  attack?: number
  hold?: number
  side?: -1 | 1
}

// Each bus owns its one-shot voices. Only stereo placement and a quiet,
// single-reflection room are shared, so layers can be faded independently.
export class Bus {
  readonly output: GainNode
  private readonly lanes: AudioNode[]
  private readonly wet: GainNode
  private readonly active = new Set<AudioScheduledSourceNode>()
  private noiseOffset = 0

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bank: Bank,
    target: AudioNode,
    private readonly reflection: number,
  ) {
    this.output = ctx.createGain()
    this.output.connect(target)
    const dry = ctx.createGain(),
      delay = ctx.createDelay()
    const lowPass = ctx.createBiquadFilter()
    this.wet = ctx.createGain()
    delay.delayTime.value = reflection
    lowPass.frequency.value = 3450
    this.wet.gain.value = 0.105
    dry.connect(this.output)
    dry.connect(delay).connect(lowPass).connect(this.wet).connect(this.output)
    const lane = (position: number) => {
      if (!ctx.createStereoPanner) return dry
      const panner = ctx.createStereoPanner()
      panner.pan.value = position
      panner.connect(dry)
      return panner
    }
    this.lanes = [lane(-0.32), dry, lane(0.32)]
  }

  private voice(
    source: AudioScheduledSourceNode,
    node: AudioNode,
    at: number,
    level: number,
    tail: number,
    shape: Shape,
  ) {
    const gain = this.ctx.createGain()
    const peak = at + (shape.attack ?? 0.004),
      end = peak + (shape.hold ?? 0)
    gain.gain.setValueAtTime(0, at).linearRampToValueAtTime(level, peak)
    if (end > peak) gain.gain.exponentialRampToValueAtTime(level * 0.68, end)
    gain.gain.exponentialRampToValueAtTime(0.0001, end + tail)
    node.connect(gain).connect(this.lanes[(shape.side ?? 0) + 1])
    source.stop(end + tail + 0.01)
    this.active.add(source)
    source.onended = () => {
      this.active.delete(source)
      source.disconnect()
      gain.disconnect()
    }
  }

  tone(at: number, wave: Tone, freq: number, level: number, tail: number, shape: Shape = {}) {
    const source = this.ctx.createOscillator()
    if (wave === 'sine' || wave === 'triangle') source.type = wave
    else source.setPeriodicWave(this.bank.waves[wave])
    source.frequency.setValueAtTime(freq, at)
    if (shape.to)
      source.frequency.exponentialRampToValueAtTime(shape.to, at + (shape.slide ?? tail * 0.35))
    source.start(at)
    this.voice(source, source, at, level, tail, shape)
  }

  noise(at: number, freq: number, level: number, tail: number, shape: Shape = {}) {
    const source = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter()
    source.buffer = this.bank.noise
    filter.type = 'bandpass'
    filter.Q.value = 0.82
    filter.frequency.setValueAtTime(freq, at)
    if (shape.to)
      filter.frequency.exponentialRampToValueAtTime(shape.to, at + (shape.slide ?? tail * 0.35))
    source.connect(filter)
    this.noiseOffset = (this.noiseOffset + 0.157) % 0.34
    source.start(at, this.noiseOffset)
    this.voice(source, filter, at, level, tail, shape)
  }

  quack(at: number, pitch: number, level: number) {
    const source = this.ctx.createBufferSource()
    source.buffer = this.bank.quack
    source.playbackRate.value = pitch
    source.start(at)
    this.voice(source, source, at, level, 0.05, { hold: 0.21 / pitch })
  }

  fade(level: number, immediate = false) {
    const now = this.ctx.currentTime
    this.output.gain.cancelScheduledValues(now)
    if (immediate) this.output.gain.setValueAtTime(level, now)
    else this.output.gain.setTargetAtTime(level, now, 0.018)
    if (!level) {
      for (const source of this.active) source.stop(immediate ? now : now + 0.075)
      this.active.clear()
      // A suspended audio clock freezes delay memory too. Suppress the stale
      // reflection until the delay line contains only fresh samples.
      this.wet.gain.cancelScheduledValues(now)
      this.wet.gain.setValueAtTime(0, now)
      this.wet.gain.setTargetAtTime(0.105, now + this.reflection, 0.012)
    }
  }
}
