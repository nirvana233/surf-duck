// Run with `node tests/audio-smoke.mjs`. Headless Firefox without an audio
// device can still run the renderer suite with AUDIO_OFFLINE=1 BROWSER=firefox.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium, firefox, webkit } from 'playwright'
import { build } from 'vite'

const entry = fileURLToPath(new URL('../src/audio/sound.ts', import.meta.url))
const bundle = await build({
  configFile: false,
  logLevel: 'silent',
  build: { write: false, lib: { entry, name: 'DuckAudio', formats: ['iife'] } },
  plugins: [
    {
      name: 'audio-test-exports',
      transform(code, id) {
        if (id.replaceAll('\\', '/') === entry.replaceAll('\\', '/')) {
          return code + '\nexport * from "./synth"; export * from "./music"; export * from "./effects"'
        }
      },
    },
  ],
})
const engine = process.env.BROWSER || 'chromium'
assert.ok(['chromium', 'webkit', 'firefox'].includes(engine))
const browser = await {
  chromium: () =>
    chromium.launch({
      executablePath:
        process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--autoplay-policy=user-gesture-required'],
    }),
  webkit: () => webkit.launch({ executablePath: process.env.WEBKIT_PATH }),
  firefox: () => firefox.launch({ executablePath: process.env.FIREFOX_PATH }),
}[engine]()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addScriptTag({ content: [bundle].flat()[0].output[0].code })

  const report = await page.evaluate(async () => {
    const { instruments, Bus, effect, playStep } = DuckAudio
    const cues = [
      'tap',
      'start',
      'coin',
      'quack',
      'jump',
      'land',
      'boost',
      'shield',
      'hit',
      'break',
      'finish',
      'fail',
      'unlock',
      'reward',
      'countdown',
      'near',
      'star',
      'combo',
      'whoosh',
      'launch',
      'ring',
      'perfect',
      'gem',
      'strike',
      'boss',
      'fever',
      'warning',
      'jackpot',
    ]
    const tiers = { gem: 3, strike: 5 }
    const slots = cues.flatMap((id) =>
      tiers[id] ? Array.from({ length: tiers[id] }, (_, i) => [id, i + 1]) : [[id, 3]],
    )
    const rate = 24000
    const stats = (pcm, start, seconds) => {
      let sum = 0,
        peak = 0
      for (let channel = 0; channel < 2; channel++) {
        const values = pcm.getChannelData(channel)
        for (let i = rate * start; i < rate * (start + seconds); i++) {
          const v = values[i]
          sum += v * v
          peak = Math.max(peak, Math.abs(v))
        }
      }
      return { peak, rms: Math.sqrt(sum / (2 * seconds * rate)) }
    }
    // Keep the offline graph small. Otherwise the browser has to visit
    // every future oscillator for every render quantum of the entire track.
    const render = async (count, music, schedule) => {
      const results = []
      for (let start = 0; start < count; start += 4) {
        const size = Math.min(4, count - start)
        const ctx = new OfflineAudioContext(2, rate * size * 2, rate)
        const bus = new Bus(ctx, instruments(ctx), ctx.destination, music ? 0.183 : 0.074)
        if (music) bus.fade(0.75, true)
        for (let i = 0; i < size; i++) schedule(bus, 2 * i, start + i)
        const pcm = await ctx.startRendering()
        for (let i = 0; i < size; i++) results.push(stats(pcm, 2 * i, 2))
      }
      return results
    }
    const pitches = { gem: [], strike: [] }
    const sounds = await render(slots.length, false, (bus, at, i) => {
      const [id, value] = slots[i]
      if (!tiers[id]) return effect(bus, id, at + 0.05, value, i)
      // Inspect the highest bell sent to the real synth. Small differences
      // in noise or level alone wouldn't provide a rising progress cue.
      let highest = 0
      const tone = bus.tone
      bus.tone = function (...args) {
        if (args[1] === 'bell') highest = Math.max(highest, args[2])
        tone.apply(this, args)
      }
      effect(bus, id, at + 0.05, value, i)
      bus.tone = tone
      pitches[id].push(highest)
    })
    // Compare the same bars at one tempo so a tempo change alone cannot
    // pass for a different arrangement.
    const bars = await render(48, true, (bus, at, bar) => {
      const intensity = bar < 32 ? 'normal' : bar < 40 ? 'boss' : 'fever'
      const phrase = bar < 32 ? bar : 16 + (bar % 8)
      for (let i = 0; i < 16; i++) {
        playStep(bus, at + i / 8, phrase * 16 + i, phrase >= 16, phrase >= 30, intensity)
      }
    })
    // Hit all voices on one downbeat, with the full-volume backing track
    // and no master limiter. These stacks must leave some headroom.
    const combos = [
      ['start', 'boss'],
      ['coin', 'fever', 'boost', 'break'],
      ['ring', 'strike', 'gem', 'coin', 'jackpot'],
      ['jackpot', 'coin', 'land', 'gem'],
    ]
    const stacks = await render(combos.length, false, (bus, at, slot) => {
      for (let i = 0; i < 16; i++)
        playStep(bus, at + i / 8, i, true, false, slot === 1 ? 'fever' : 'boss')
      combos[slot].forEach((id, i) => effect(bus, id, at + 0.005, id === 'strike' ? 5 : 3, i))
    })
    return {
      cues: Object.fromEntries(slots.map(([id, value], i) => [id + '-' + value, sounds[i]])),
      pitches,
      bars,
      stacks,
    }
  })
  for (const [id, { peak, rms }] of Object.entries(report.cues)) {
    assert.ok(peak > 0.04 && peak < 0.95 && rms > 0.002, id + ' must be audible and unclipped')
  }
  assert.ok(report.bars.every(({ peak, rms }) => peak < 0.95 && rms > 0.008 && rms < 0.12))
  assert.ok(
    report.stacks.every(({ peak }) => peak < 0.95),
    'coincident cues must leave headroom',
  )
  for (const [id, notes] of Object.entries(report.pitches)) {
    assert.ok(
      notes.every((pitch, i) => pitch > (notes[i - 1] ?? 0)),
      id + ' must climb in pitch',
    )
  }
  for (const offset of [32, 40]) {
    const differs = report.bars
      .slice(offset, offset + 8)
      .some(({ rms }, i) => Math.abs(rms - report.bars[16 + i].rms) > 0.001)
    assert.ok(differs, 'special music must change the arrangement')
  }

  console.log(
    engine,
    'offline audio passed:',
    Object.keys(report.cues).length,
    'cue variants,',
    report.bars.length,
    'bars, stacked cues',
  )
  if (process.env.AUDIO_OFFLINE !== '1') {
    await checkPlayback(page)
    console.log(
      engine,
      'playback passed: gesture, motion, intensity, warning cooldown, pause, mute, visibility, destroy',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

// Exercise the public API against a real-time context and an actual click.
async function checkPlayback(page) {
  await page.evaluate(() => {
    window.contexts = []
    window.voices = 0
    window.AudioContext = class extends AudioContext {
      constructor() {
        super()
        contexts.push(this)
      }
      createOscillator() {
        voices++
        return super.createOscillator()
      }
      createBufferSource() {
        voices++
        return super.createBufferSource()
      }
    }
    window.sound = new DuckAudio.Sound()
    sound.scene('home')
    sound.play('tap')
    sound.setSound(false)
    sound.setMusic(false)
    sound.setIntensity('boss')
    sound.unlock()
  })
  assert.equal(await page.evaluate(() => contexts.length), 0)
  await page.evaluate(() => {
    sound.destroy()
    window.sound = new DuckAudio.Sound()
    document.body.innerHTML = '<button>Start</button>'
    document.querySelector('button').onclick = () => {
      sound.unlock()
      sound.unlock()
      sound.play('tap')
    }
  })
  assert.equal(await page.evaluate(() => contexts.length), 0)
  await page.click('button')
  const waitState = (state) => page.waitForFunction((expected) => contexts[0]?.state === expected, state)
  await waitState('running')
  assert.equal(await page.evaluate(() => contexts.length), 1)
  assert.equal(
    await page.evaluate(() => {
      sound.scene('play')
      sound.scene('play')
      const before = voices
      for (let i = 0; i < 300; i++) {
        sound.setMotion(0.1 + 0.003 * i, i > 220)
        sound.setIntensity(i > 220 ? 'fever' : 'boss')
      }
      return voices - before
    }),
    1,
  )
  assert.ok(
    await page.evaluate(() => {
      const before = voices
      sound.play('warning')
      const first = voices
      sound.play('warning')
      return first > before && voices === first
    }),
  )
  assert.ok(
    await page.evaluate(async () => {
      sound.play('boss')
      sound.scene('pause')
      const before = voices
      await new Promise((resolve) => setTimeout(resolve, 180))
      if (voices !== before) return false
      sound.play('tap')
      return voices > before
    }),
  )
  await page.evaluate(() => {
    sound.scene('play')
    sound.play('fever')
    sound.setIntensity('boss')
  })
  await page.evaluate(() => sound.scene('hidden'))
  await waitState('suspended')
  assert.ok(
    await page.evaluate(() => {
      const before = voices
      sound.setIntensity('fever')
      sound.play('gem', 3)
      sound.play('hit')
      return voices === before
    }),
  )
  await page.evaluate(() => sound.scene('pause'))
  await waitState('running')
  await page.evaluate(() => {
    sound.setMusic(false)
    sound.setSound(false)
  })
  await waitState('suspended')
  await page.evaluate(() => sound.setSound(true))
  await waitState('running')
  assert.ok(
    await page.evaluate(() => {
      const before = voices
      sound.scene('result')
      sound.play('finish')
      return voices > before
    }),
  )
  await page.evaluate(() => {
    sound.destroy()
    sound.destroy()
    sound.unlock()
  })
  await waitState('closed')
  assert.equal(await page.evaluate(() => contexts.length), 1)
}
