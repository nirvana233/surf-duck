import { randomSource, type Course } from '../game/course'
import type { SceneryKind } from '../art/islands'

export type Decor = {
  kind: SceneryKind
  at: number
  side: number
  elevation: number
  turn: number
  size: number
}
export const sceneKinds: SceneryKind[] = ['palms', 'beach', 'lighthouse', 'slide', 'sailboat', 'balloon']

export function planDecor(c: Course) {
  const rng = randomSource(c.seed)
  const result: Decor[] = []
  const isle = (kind: SceneryKind, at: number, sign: number, dist: number, size: number) => {
    const air = kind === 'balloon'
    result.push({
      kind,
      at,
      side: dist * sign,
      elevation: air ? 5.3 + 1.8 * rng() : 0,
      turn: -sign * (0.28 + rng() * 0.32),
      size,
    })
  }
  const first: SceneryKind[] = ['slide', 'beach', 'lighthouse', 'palms']
  const recent = [first[c.world], first[(c.world + 2) % 4]]
  isle(recent[0], 12, -1, 10.82, 1.06)
  isle(recent[1], 17, 1, 10.9, 1.08)
  isle('sailboat', -2, 1, 8.6, 1)
  isle('sailboat', 31, -1, 8.7, 0.91)
  isle('balloon', 38, 1, 8.7, 0.92)
  isle(c.world === 1 || c.world === 3 ? 'slide' : 'palms', 34, 1, 11.5, 0.83)
  let nextBalloon = 93
  let sign = -1
  for (let d = 48; d < c.length + 83; d += 10 + rng() * 4.6) {
    const allowed = sceneKinds.slice(0, 5).filter((k) => !recent.slice(-3).includes(k))
    const kind = allowed[Math.floor(rng() * allowed.length)]
    recent.push(kind)
    isle(kind, d, sign, kind === 'sailboat' ? 8.2 : 11.47 + rng() * 1.1, 0.8 + rng() * 0.36)
    if (d >= nextBalloon) {
      isle('balloon', d + 3, -sign, 7 + rng() * 10, 0.83 + rng() * 0.43)
      nextBalloon = d + 53 + rng() * 29
    }
    sign *= -1
  }
  return result
}
export function sceneryDistance(p: Decor, aspect: number) {
  // Hold some depth on narrow screens so the first islands frame the bend.
  return p.at + Math.max(0, Math.min(1, (1 - aspect) * 1.96)) * 11
}
