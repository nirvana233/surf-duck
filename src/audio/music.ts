import { type Bus, hz } from './synth'

export type Intensity = 'normal' | 'boss' | 'fever'

// "Sun on the Water", in G. A chord carries two bass notes followed by
// the voicing for the three-string upstroke. Each character is a sixteenth.
const G = [43, 50, 59, 62, 67],
  D = [38, 45, 57, 62, 66]
const D7 = [38, 45, 60, 62, 66],
  Em = [40, 47, 55, 59, 64]
const C = [36, 43, 55, 60, 64],
  Am7 = [45, 40, 55, 60, 64]
const Bm7 = [47, 42, 57, 62, 66]
const melody: Record<string, number> = {
  e: 64,
  g: 67,
  a: 69,
  b: 71,
  C: 72,
  D: 74,
  E: 76,
  F: 78,
  G: 79,
  A: 81,
  B: 83,
}
const bars: [number[], string][] = [
  [G, 'D..E..G...D...b.'],
  [D, 'a.....D.........'],
  [Em, 'b..D..E...G...E.'],
  [C, 'D...C.......a...'],
  [G, 'b..a..g...b...D.'],
  [Am7, 'E.....C.....a...'],
  [D7, 'a.....C...D...F.'],
  [G, 'G...............'],

  [Em, '..B...G..E....D.'],
  [Bm7, 'b.....D.....b...'],
  [C, '..A...G..E....D.'],
  [G, 'b.....g.........'],
  [Am7, 'a..b..C...E.....'],
  [C, '..G...E...D...C.'],
  [D, 'a...D..F..A...F.'],
  [G, 'G.....D...g.....'],
]

// "Eight Arms". Start in the relative minor so a pickup can sound over
// either score. The lower brass calls a short phrase, then the pan answers.
const battle: [number[], string][] = [
  [Em, 'E..E..b...D...E.'],
  [C, 'G.....E...D.C...'],
  [Am7, 'C..C..a...e...a.'],
  [Bm7, 'b.....D...F...D.'],
  [Em, 'E..D..b...E...G.'],
  [C, 'E.....D...C.....'],
  [D, 'a..D..F...A...F.'],
  [Bm7, 'D.....b...D.F...'],
]

// Absolute times are scheduled against the audio clock, independently of FPS.
// A second pass leaves alternating bars for an answering mallet pattern.
export function playStep(
  bus: Bus,
  at: number,
  tick: number,
  racing: boolean,
  boosting: boolean,
  intensity: Intensity = 'normal',
) {
  const bar = Math.floor(tick / 16),
    step = tick % 16
  const boss = racing && intensity === 'boss'
  const fever = racing && intensity === 'fever'
  const score = boss ? battle : bars
  const [chord, line] = score[bar % score.length]
  const answer = !boss && bar % 32 >= 16 && bar % 2 === 1
  const fill = bar % 4 === 3
  const offBeat = step % 4 === 2
  const t = at + (step % 2 && !fever ? 0.012 : 0)

  const extraKick = fever
    ? step % 4 === 0
    : boss
      ? step === 6 || step === 11
      : racing && step === 6 && bar % 2 === 1
  if (step === 0 || step === 8 || extraKick) {
    bus.tone(t, 'sine', 168, racing ? 0.205 : 0.125, 0.33, { to: 56, slide: 0.078, attack: 0.002 })
    if (racing) bus.noise(t, 1850, 0.046, 0.056)
  }
  if (step === 4 || step === 12) {
    if (racing) {
      bus.noise(t, 1450, 0.145, 0.22, { side: 1 })
      bus.noise(t + 0.014, 2800, 0.106, 0.185, { side: -1 })
    }
    bus.tone(t, 'triangle', 452, 0.08, 0.13, { to: 245, slide: 0.016 })
  }
  if (offBeat || (racing && step % 4 === 0) || ((boosting || fever) && step % 4 === 3)) {
    bus.noise(t, 6300, offBeat ? 0.062 : 0.027, offBeat ? 0.155 : 0.087, { side: -1 })
  }
  if (boss && (step === 3 || step === 7 || step === 13 || (fill && step >= 14))) {
    const pitch = step < 8 ? 235 : 345 - (step - 13) * 65
    bus.tone(t, 'pan', pitch, 0.135, 0.26, { to: pitch * 0.54, slide: 0.057, side: step === 7 ? -1 : 1 })
  } else if (step === 7 || (step === 15 && fill) || (step === 13 && bar % 2 === 1)) {
    bus.tone(t, 'pan', step === 7 ? 372 : 478, 0.088, 0.18, { to: 246, slide: 0.04, side: 1 })
  }

  if (step === 0 || step === 6 || step === 10 || (racing && step === 14) || (boss && step === 8)) {
    const bass = step === 6 ? chord[1] : step === 14 || (fever && step === 10) ? chord[0] + 12 : chord[0]
    bus.tone(t, 'bass', hz(bass + 1), step === 14 ? 0.088 : 0.155, 0.28, {
      to: hz(bass),
      slide: 0.026,
      hold: step === 0 ? 0.22 : 0.095,
    })
  }
  if (step === 2 || step === 10 || (step === 14 && !fill) || (racing && !boss && !fever && step === 5)) {
    for (let string = 0; string < 3; string++) {
      bus.tone(
        t + 0.008 * string,
        'pluck',
        hz(chord[2 + string]),
        offBeat ? 0.093 : 0.057,
        offBeat ? 0.34 : 0.17,
        { side: -1 },
      )
    }
  }

  const note = melody[line[step]]
  if (fever) {
    // A two-beat fanfare works even if the pickup lands mid-bar. Keep the
    // existing chord and clock, then fall straight back into the same phrase.
    const slot = step % 8
    if (slot === 0 || slot === 3 || slot === 6) {
      const top = chord[slot === 3 ? 3 : 4] + 12
      bus.tone(t, 'pan', hz(top), 0.141, 0.35, { hold: 0.035, side: 1 })
      bus.tone(t + 0.008, 'brass', hz(top - 12), 0.101, 0.24, { side: -1 })
    } else if (slot === 1 || slot === 5) {
      bus.tone(t, 'bell', hz(chord[slot === 1 ? 2 : 3] + 24), 0.077, 0.27, { side: 1 })
    }
  } else if (note && boss && bar % 2 === 0) {
    bus.tone(t, 'brass', hz(note - 11), 0.175, 0.32, {
      to: hz(note - 12),
      slide: 0.028,
      hold: 0.063,
      side: 1,
    })
  } else if (note && !answer) {
    const f = hz(note)
    bus.tone(t, 'pan', f * 1.02, racing ? 0.146 : 0.172, 0.54, { to: f, slide: 0.024, side: 1 })
    bus.tone(t, 'sine', f * 4.06, 0.018, 0.085, { side: 1 })
  } else if (answer && (step === 1 || step === 6 || step === 11)) {
    bus.tone(t, 'bell', hz(chord[step === 6 ? 4 : 3] + 12), 0.126, 0.58, { side: 1 })
  }
  if (boosting && !fever && step % 4 === 1) {
    bus.tone(t, 'bell', hz(chord[step % 8 === 1 ? 2 : 4] + 24), 0.052, 0.22, { side: 1 })
  }
}
