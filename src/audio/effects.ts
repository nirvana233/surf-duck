import { type Bus, hz } from './synth'

export type SoundId =
  | 'tap'
  | 'start'
  | 'coin'
  | 'quack'
  | 'jump'
  | 'land'
  | 'boost'
  | 'shield'
  | 'hit'
  | 'break'
  | 'finish'
  | 'fail'
  | 'unlock'
  | 'reward'
  | 'countdown'
  | 'near'
  | 'star'
  | 'combo'
  | 'whoosh'
  | 'launch'
  | 'ring'
  | 'perfect'
  | 'gem'
  | 'boss'
  | 'strike'
  | 'jackpot'
  | 'fever'
  | 'warning'

// The first run climbs, then the high notes cycle within a comfortable range.
const coinRun = [
  67, 71, 74, 76, 79, 81, 83, 86, 74, 76, 79, 81, 83, 81, 83, 86, 71, 74, 76, 79, 81, 79, 83, 86,
]
const strikeRun = [59, 62, 67, 71, 74]
const gemRun = [
  [71, 74, 79],
  [74, 79, 83],
  [76, 79, 83, 86, 91],
]

export function effect(bus: Bus, id: SoundId, t: number, value: number, take: number) {
  const bell = (delay: number, note: number, level: number, tail = 0.55) => {
    const f = hz(note)
    bus.tone(t + delay, 'bell', f * 0.96, level, tail, { to: f, slide: 0.018 })
    bus.tone(t + delay + 0.006, 'sine', f * 2.016, level * 0.21, tail * 0.53)
  }
  const arp = (notes: number[], spacing: number, level: number) =>
    notes.forEach((note, i) => bell(spacing * i, note, level))
  const splash = (delay: number, level: number) => {
    bus.noise(t + delay, 480, level, 0.65, { to: 1800, slide: 0.15, attack: 0.012 })
    bus.noise(t + delay + 0.045, 3100, level * 0.52, 0.68, { to: 1220, attack: 0.048, side: 1 })
    for (let i = 0; i < 5; i++) {
      const f = [290, 560, 380, 740, 610][i]
      bus.tone(t + delay + 0.032 * i, 'sine', f, level / (3 + i), 0.15, {
        to: f * 2.2,
        slide: 0.058,
        side: i % 2 ? -1 : 1,
      })
    }
  }
  const swoop = (from: number, to: number, level: number) =>
    bus.noise(t, from, level, 0.36, { to, slide: 0.21, attack: 0.089 })
  const index = Math.max(0, Math.floor(value) - 1)
  const tier = Math.min(2, index)

  switch (id) {
    case 'tap':
      bus.tone(t, 'pan', 485, 0.195, 0.135, { to: 815, slide: 0.024 })
      bus.tone(t + 0.014, 'sine', 273, 0.11, 0.099)
      break
    case 'start':
      arp([67, 71, 74, 79], 0.069, 0.164)
      bus.tone(t + 0.215, 'brass', hz(67), 0.105, 0.33, { hold: 0.082 })
      bus.quack(t + 0.285, 1.13, 0.38)
      break
    case 'quack':
      bus.quack(t, [1, 1.09, 0.93, 1.155][take % 4], 0.52)
      break
    case 'coin': {
      const note = coinRun[index < 8 ? index : 8 + ((index - 8) % 16)]
      bus.tone(t, 'sine', hz(note - 13), 0.104, 0.114, { to: hz(note - 6), slide: 0.031 })
      bell(0.021, note, note < 80 ? 0.168 : 0.132, 0.385)
      break
    }
    case 'combo':
      arp([74, 79, 83, 86], 0.044, 0.099)
      break
    case 'gem': {
      // Three rising answers. Only the final jewel resolves to the high G.
      const notes = gemRun[tier]
      bus.tone(t, 'pan', hz(notes[0] - 19), 0.153, 0.24, { to: hz(notes[0] - 7), slide: 0.038 })
      notes.forEach((note, i) => bell(0.036 + i * 0.051, note, 0.147 - 0.009 * i, 0.57))
      if (tier === 2) bus.tone(t + 0.24, 'pan', hz(67), 0.14, 0.67, { side: 1 })
      break
    }
    case 'warning':
      // Short, dry woodblocks leave room for the jump and landing cues.
      for (let i = 0; i < 2; i++) {
        bus.tone(t + 0.116 * i, 'pluck', i ? 785 : 659, 0.148, 0.147, { to: i ? 622 : 523, slide: 0.065 })
        bus.noise(t + 0.116 * i, 1240, 0.071, 0.078)
      }
      break
    case 'boss':
      // A pair of low horn calls over a rolling drum. The fifth keeps
      // the call audible on phone speakers that roll off the root.
      bus.noise(t, 540, 0.217, 0.73, { to: 1420, slide: 0.39 })
      for (const [offset, note] of [
        [0, 47],
        [0.245, 40],
      ]) {
        const hold = offset ? 0.245 : 0.055
        for (const pitch of [note, note + 7]) {
          bus.tone(t + offset, 'brass', hz(pitch + 3), pitch === note ? 0.21 : 0.136, 0.36, {
            to: hz(pitch),
            slide: 0.056,
            attack: 0.016,
            hold,
          })
        }
      }
      for (let i = 0; i < 3; i++)
        bus.tone(t + 0.122 * i, 'pan', 234 - 25 * i, 0.139, 0.29, { to: 88, slide: 0.089 })
      break
    case 'strike': {
      const note = strikeRun[Math.min(index, strikeRun.length - 1)]
      bus.noise(t, 1750, 0.272, 0.29, { to: 420, slide: 0.061 })
      bus.tone(t, 'sine', 325, 0.243, 0.36, { to: 65, slide: 0.082 })
      bus.tone(t + 0.04, 'brass', hz(note - 7), 0.178, 0.31, {
        to: hz(note),
        slide: 0.071,
        hold: 0.064,
      })
      bell(0.107, note + 12, 0.141, 0.41)
      break
    }
    case 'jackpot':
      // Leave the impact open in case a strike lands on the same frame.
      arp([62, 67, 71, 74, 76, 79, 83, 86], 0.049, 0.114)
      for (const note of [55, 62, 71]) {
        bus.tone(t + 0.343, 'brass', hz(note), 0.123, 0.42, { hold: 0.127 })
      }
      bus.noise(t + 0.33, 6150, 0.146, 0.72, { to: 3120 })
      bell(0.54, 91, 0.105, 0.61)
      break
    case 'fever':
      // An oversized, pitched-down quack rides a rising octave.
      bus.noise(t, 280, 0.247, 0.6, { to: 3630, slide: 0.29, attack: 0.135 })
      for (const [delay, note] of [
        [0, 43],
        [0.086, 50],
      ]) {
        bus.tone(t + delay, 'brass', hz(note), 0.176, 0.38, {
          to: hz(note + 12),
          slide: 0.218,
          hold: 0.175,
        })
      }
      bus.quack(t + 0.23, 0.64, 0.477)
      break
    case 'jump':
      bus.tone(t, 'pan', 224, 0.188, 0.42, { to: 932, slide: 0.214, hold: 0.09 })
      swoop(420, 3200, 0.17)
      break
    case 'launch':
      bus.tone(t, 'pan', 163, 0.186, 0.495, { to: 1174, slide: 0.305, hold: 0.104 })
      bus.tone(t + 0.015, 'sine', 82, 0.165, 0.385, { to: 587, slide: 0.31 })
      swoop(315, 4150, 0.245)
      break
    case 'ring':
      bus.tone(t, 'pan', 370, 0.166, 0.46, { to: 588, slide: 0.074, hold: 0.02 })
      arp([79, 83, 86], 0.053, 0.112)
      break
    case 'perfect':
      swoop(2510, 530, 0.151)
      bell(0.036, 83, 0.104)
      bell(0.108, 79, 0.124)
      break
    case 'land':
      bus.tone(t, 'sine', 215, 0.22, 0.33, { to: 62, slide: 0.077 })
      splash(0, 0.244)
      break
    case 'shield':
      bus.tone(t, 'sine', 145, 0.22, 0.41, { to: 588, slide: 0.16, hold: 0.054 })
      arp([71, 76, 83], 0.086, 0.134)
      break
    case 'boost':
      swoop(360, 4300, 0.235)
      bus.tone(t, 'bass', 91, 0.21, 0.45, { to: 204, slide: 0.27, hold: 0.098 })
      arp([62, 67, 71, 74, 79], 0.046, 0.122)
      break
    case 'hit':
      bus.tone(t, 'brass', 235, 0.27, 0.44, { to: 72, slide: 0.098, hold: 0.03 })
      bus.noise(t, 722, 0.34, 0.43, { to: 245 })
      bus.quack(t + 0.068, 0.78, 0.43)
      break
    case 'break':
      bus.noise(t, 3110, 0.242, 0.29, { to: 1150 })
      for (let i = 0; i < 6; i++) {
        bus.tone(t + 0.026 * i, 'bell', 1880 - 229 * i, 0.1, 0.25, {
          to: 1150 - 159 * i,
          side: i % 2 ? -1 : 1,
        })
      }
      break
    case 'finish': {
      // A two-beat answer to the opening theme, followed by a G6 chord.
      const fanfare = [
        [0, 67],
        [0.115, 71],
        [0.23, 74],
        [0.425, 74],
        [0.54, 79],
      ]
      for (const [offset, note] of fanfare) {
        bus.tone(t + offset, 'brass', hz(note), 0.2, 0.35, { hold: note === 79 ? 0.225 : 0.051 })
      }
      for (const note of [55, 62, 71, 76])
        bus.tone(t + 0.54, 'pan', hz(note), 0.107, 0.72, { hold: 0.099 })
      bell(0.62, 86, 0.12, 0.74)
      bus.noise(t + 0.54, 5100, 0.112, 0.82)
      break
    }
    case 'fail':
      bus.tone(t, 'bass', 159, 0.215, 0.33, { to: 51, slide: 0.068 })
      bus.quack(t, 0.83, 0.4)
      bus.tone(t + 0.096, 'brass', 326, 0.16, 0.29, { to: 276, slide: 0.14, hold: 0.094 })
      bus.tone(t + 0.32, 'brass', 245, 0.17, 0.58, { to: 121, slide: 0.28, hold: 0.155 })
      splash(0.37, 0.135)
      break
    case 'star':
      bell(0, [74, 79, 83][tier], 0.19, 0.77)
      if (value >= 3) bell(0.088, 86, 0.118, 0.64)
      break
    case 'reward':
      arp([79, 74, 79, 83, 86], 0.066, 0.149)
      break
    case 'unlock':
      arp([67, 71, 74, 76, 79, 83, 86], 0.074, 0.132)
      bus.tone(t + 0.421, 'pan', hz(67), 0.197, 0.74)
      bus.quack(t + 0.54, 1.17, 0.388)
      break
    case 'countdown':
      bus.tone(t, 'pan', hz(value === 1 ? 79 : 74), 0.206, 0.245, { hold: 0.036 })
      break
    case 'near':
      swoop(3580, 440, 0.22)
      bus.tone(t, 'sine', 781, 0.088, 0.32, { to: 232, slide: 0.175, attack: 0.045 })
      break
    case 'whoosh':
      swoop(1730, 470, 0.207)
      break
  }
}
