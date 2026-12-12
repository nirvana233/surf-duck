import type { Course, Item, ItemKind } from './course'
import { arc, JUMP_HEIGHT, JUMP_TIME, LANE, RAMP_HEIGHT, RAMP_TIME, TWIN_OFFSET } from './flight'
import { PER_WORLD, stages, jumpBeat, rampBeat } from './levels'

type Point = { time: number; x: number; key: string; turn?: -1 | 1 }
const smooth = (u: number) => u * u * (3 - 2 * u)

function trailX(p: Point, q: Point, at: number) {
  // Hold a line through contact, especially on takeoff. A curve between
  // different pads shows players that they can steer while airborne.
  const from = p.x + (p.turn ?? 0) * LANE
  if (p.turn && at < p.time + 0.55) {
    return p.x + (from - p.x) * smooth((at - p.time) / 0.55)
  }
  const start = p.time + (rampBeat(p.key) ? 0.91 : 0.13)
  const end = q.time - (jumpBeat(q.key) ? 0.32 : 0.2)
  const u = Math.min(1, Math.max(0, (at - start) / (end - start)))
  return from + (q.x - from) * smooth(u)
}
function trailY(p: Point, at: number) {
  const delta = at - p.time
  if (rampBeat(p.key) && delta >= 0 && delta < RAMP_TIME)
    return RAMP_HEIGHT * arc(delta / RAMP_TIME) + 0.57 * (1 - delta / RAMP_TIME)
  if (jumpBeat(p.key)) return JUMP_HEIGHT * arc(delta / JUMP_TIME + 0.5)
  return 0
}

export function campaign(race: { mode: 'level'; level: number }): Course {
  const stage = stages[race.level - 1]
  if (!stage) throw new RangeError('Invalid stage')
  const { speed, bend, beats } = stage
  const world = Math.floor((race.level - 1) / PER_WORLD)
  const seed = 0x7ca61c + race.level * 827
  const items: Item[] = []
  let diamonds = 0,
    coinCount = 0
  const put = (kind: ItemKind, time: number, x: number, y = 0, swing = 0, phase = 0) => {
    const it: Item = { kind, d: time * speed, x, y, swing, phase, used: false }
    if (kind === 'gem') it.bit = 1 << diamonds++
    if (kind === 'coin') coinCount++
    items.push(it)
    return it
  }
  const path: Point[] = [{ time: 0.65, x: 0, key: 'O' }]
  for (const [t, row, turn] of beats) {
    const main = row.search(/[A-Z]/)
    path.push({ time: t, x: (main - 1) * LANE, key: row[main], turn })
    for (let lane = 0; lane < 3; lane++) {
      const key = row[lane]
      const x = (lane - 1) * LANE
      switch (key) {
        case 'f':
        case 'm':
        case 'F':
          put('puffer', t, x, 0.62, key === 'm' ? 1.05 : 0, 0)
          break
        case 'b':
        case 'J':
        case 'D':
          put('bar', t, x, 0.38)
          break
        case '#':
        case '>':
        case '<':
          put('bumper', t, x, 0, key === '>' ? 2.57 : key === '<' ? -2.57 : 0)
          break
        case 'x':
          put('tentacle', t, x)
          break
        case 's':
        case 'S':
        case 'T':
          put(
            'spinner',
            t,
            x,
            0.48,
            (lane === 2 ? -1 : 1) * (2.05 + world * 0.39),
            key === 's' ? 1.03 : 0.12,
          )
          break
        case 'v':
        case 'V':
        case 'K':
          put('vortex', t, x)
          break
        case 'W':
        case 'H':
          put('breaker', t, 0, 0.43)
          break
        case 'Y':
          put('breaker', t - TWIN_OFFSET, 0, 0.43).crest = 'first'
          put('breaker', t + TWIN_OFFSET, 0, 0.43).crest = 'second'
          break
        case 'B':
          put('booster', t, x)
          // Three lanes of coins in two fans, far enough from the next gate.
          for (let i = 0; i < 7; i++)
            for (const side of [-1, 1]) {
              const u = i / 6
              put('coin', t + 0.27 + u * 2.15, side * (1.24 + 2.09 * arc(u)), 1.07 + arc(u) * 0.7)
            }
          break
        case 'R':
        case 'A':
          put('ramp', t, x).turn = turn
          put('ring', t + RAMP_TIME * 0.5, x + (turn ?? 0) * LANE, RAMP_HEIGHT + 0.84)
          break
        case 'C':
          put('chest', t, x, 0.75)
          break
        case ':':
          for (let n = -2; n <= 2; n++) put('coin', t + n * 0.23, x, 0.86)
      }
      if (key === 'G') put('gem', t, x, 1.07)
      if ('DTHK'.includes(key)) put('gem', t, x, 2.67)
      if (key === 'A') put('gem', t + 0.89, x + (turn ?? 0) * LANE, 3.02)
    }
  }
  const duration = path[path.length - 1].time + 2.03
  path.push({ time: duration - 0.52, x: 0, key: 'O' })
  const interval = race.level === 1 ? 0.334 : stage.health ? 0.34 : 0.286
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i]
    const n = Math.max(1, Math.round((q.time - p.time) / interval))
    if (p.turn) {
      // This arc always has three readable coins, even in short boss sequences.
      for (const delta of [0.14, 0.31, 0.47]) {
        const at = p.time + delta
        put('coin', at, trailX(p, q, at), 0.86 + trailY(p, at))
      }
    }
    for (let j = 1; j <= n; j++) {
      const at = p.time + ((q.time - p.time) * j) / n
      // Leave room for diamonds, the centre of the hoop, and the bustable rows.
      if (
        ('DTHKGCF'.includes(q.key) && q.time - at < 0.21) ||
        (p.turn && at - p.time < 0.56) ||
        (rampBeat(p.key) &&
          (Math.abs(at - p.time - 0.63) < 0.1 || (p.key === 'A' && Math.abs(at - p.time - 0.89) < 0.19)))
      )
        continue
      put('coin', at, trailX(p, q, at), 0.86 + Math.max(trailY(p, at), trailY(q, at)))
    }
  }
  items.sort((a, b) => a.d - b.d)
  return {
    race,
    stage,
    world,
    speed,
    bend,
    seed,
    length: Math.round(duration * speed),
    items,
    coinCount,
    target: stage.goal === 'coins' ? stage.target : Math.ceil(coinCount * 0.62),
  }
}
