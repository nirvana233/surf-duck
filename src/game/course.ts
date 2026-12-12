import { WORLD_NAMES, type Stage } from './levels'
import { campaign } from './campaign'
import { RAMP_TIME, RAMP_HEIGHT, arc } from './flight'

// Distances are in metres. Objects move towards the camera along +Z.
export const HALF_WIDTH = 4.6
export const PLAYER_LIMIT = HALF_WIDTH - 0.64
export { LEVELS, LEVEL_NAMES, PER_WORLD, WORLD_NAMES } from './levels'
export type Race = { mode: 'level'; level: number } | { mode: 'daily'; day: string } | { mode: 'endless' }
export type ItemKind =
  | 'coin'
  | 'puffer'
  | 'ramp'
  | 'ring'
  | 'bar'
  | 'gem'
  | 'tentacle'
  | 'bumper'
  | 'spinner'
  | 'booster'
  | 'chest'
  | 'breaker'
  | 'vortex'
export type Item = {
  kind: ItemKind
  x: number
  d: number
  y: number
  swing: number
  phase: number
  // Picked up, smashed, or dismissed by a boss knockout. No longer in the scene.
  used: boolean
  // Still on the water, but already triggered. Never award a second pass.
  passed?: boolean
  turn?: -1 | 1
  crest?: 'first' | 'second'
  bit?: number
}
export type Course = {
  race: Race
  world: number
  seed: number
  speed: number
  length: number
  items: Item[]
  coinCount: number
  target: number
  bend: number
  stage?: Stage
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// One challenge per calendar day in China Standard Time, also when a friend opens a link abroad.
export function dayStamp(now = Date.now()): string {
  return new Date(now + 8 * 3600_000).toISOString().slice(0, 10).replace(/-/g, '')
}

export function randomSource(seed: number) {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function itemX(it: Item, distance: number) {
  if (!it.swing || it.kind === 'spinner') return it.x
  // Sliding doors converge to their marked lane before contact.
  if (it.kind === 'bumper') {
    const u = clamp((it.d - distance - 3) / 15, 0, 1)
    return it.x + it.swing * u * u * (3 - 2 * u)
  }
  return it.x + it.swing * Math.sin((distance - it.d) * 0.128 + it.phase)
}

export { RAMP_TIME, RAMP_HEIGHT, arc } from './flight'
const lanes = [-2.88, 0, 2.88]
type Pattern = 'line' | 'weave' | 'launch' | 'cross' | 'jump' | 'slalom' | 'split' | 'rush'

// Build in time-sized sections instead of uniform rows. All hazards leave a
// traversable lane or a jump window. A trail of coins marks a viable route.
export function makeCourse(race: Race, wave = 1): Course {
  if (race.mode === 'level') return campaign(race)
  const daily = race.mode === 'daily'
  const level = daily ? 14 : Math.min(24, 4 + 2 * wave)
  const seed = daily ? Number(race.day) ^ 0x442acf : (0x3a61c + Math.imul(wave, 15731)) >>> 0
  const rng = randomSource(seed)
  const world = daily ? Math.floor(rng() * 4) : (wave - 1) % WORLD_NAMES.length
  const speed = daily ? 15.5 : 13 + 7 * (1 - Math.exp((1 - wave) / 5.5))
  const items: Item[] = []
  const add = (kind: ItemKind, t: number, x: number, y: number, swing = 0, phase = 0) => {
    items.push({ kind, x, d: t * speed, y, swing, phase, used: false })
  }
  const fish = (t: number, lane: number, swing = 0, phase = 0) =>
    add('puffer', t, lanes[lane], 0.62, swing, phase)
  const coin = (t: number, x: number, y = 0.86) => add('coin', t, x, y)
  const trail = (start: number, n: number, from: number, to = from, step = 0.27) => {
    for (let i = 0; i < n; ++i) {
      const p = n > 1 ? i / (n - 1) : 0
      coin(start + i * step, lerp(from, to, p * p * (3 - 2 * p)))
    }
  }
  const launch = (t: number, x: number) => {
    add('ramp', t, x, 0)
    for (let i = 1; i <= 5; ++i) {
      const u = i / 6
      coin(t + u * RAMP_TIME, x, 0.86 + RAMP_HEIGHT * arc(u))
    }
    add('ring', t + RAMP_TIME * 0.5, x, RAMP_HEIGHT + 0.84)
  }
  const branch = (lane: number) => (lane === 1 ? (rng() > 0.5 ? 2 : 0) : 1)
  const next = (prev: number) => branch(prev)
  let slot = 1
  trail(1.02, 5, 0)
  const patterns: Pattern[] = ['line', 'weave', 'launch', 'jump', 'slalom', 'split']
  if (level >= 4) patterns.push('cross')
  if (level >= 8) patterns.push('rush')
  const signature: Pattern[] = ['weave', 'slalom', 'launch', 'cross', 'split', 'rush']
  const count = daily ? 19 : 8
  const spacing = daily ? 2.64 : 2.94 - (level - 1) * 0.019
  let t = 2.82
  let last: Pattern | null = null
  for (let section = 0; section < count; section++) {
    let pattern = patterns[Math.floor(rng() * patterns.length)]
    if (section % 4 === 1) pattern = signature[(level - 1) % 6]
    if (section % 5 === 3) pattern = 'launch'
    if (pattern === last) pattern = last === 'weave' ? 'split' : 'weave'
    const prev = slot
    const start = lanes[prev]
    slot = next(prev)
    const x = lanes[slot]
    const other = 3 - slot - prev
    const gap = spacing
    switch (pattern) {
      case 'line':
        trail(t, 5, start, x)
        fish(t + 1.1, prev)
        if (level >= 3) fish(t + 1.1, other)
        trail(t + 1.36, 4, x)
        break
      case 'weave':
        trail(t, 4, start, x, 0.33)
        fish(t + 1, prev)
        trail(t + 1.28, 4, x, start, 0.32)
        fish(t + 2.17, slot)
        if (level >= 7) fish(t + 2.17, other)
        slot = prev
        break
      case 'launch':
        trail(t, 4, start, x, 0.25)
        add('puffer', t + 0.97, start, 0.62)
        launch(t + 1.09, x)
        if (level > 2) add('bar', t + 1.72, x, 0.35)
        if (level > 8) fish(t + 1.72, other)
        break
      case 'cross':
        // The two swimmers sweep the remaining space, never the marked lane.
        trail(t, 4, start, x, 0.27)
        trail(t + 1.08, 5, x)
        fish(t + 1.39, prev, 0.95, Math.PI * 0.65)
        fish(t + 1.52, other, 0.86, Math.PI * 1.42)
        break
      case 'jump':
        trail(t, 3, start)
        add('bar', t + 1.36, start, 0.38)
        for (let i = -2; i <= 2; ++i)
          coin(t + 1.36 + i * 0.23, start, 0.86 + Math.max(0, 1.62 - i * i * 0.43))
        if (level >= 5) fish(t + 1.36, other)
        coin(t + 2.09, start)
        slot = prev
        break
      case 'slalom':
        trail(t, 5, start, x, 0.23)
        fish(t + 0.98, prev)
        if (level > 3) fish(t + 0.98, other)
        slot = next(slot)
        trail(t + 1.24, 5, x, lanes[slot], 0.24)
        fish(t + 2.17, lanes.indexOf(x))
        break
      case 'split':
        trail(t, 4, start, x, 0.25)
        fish(t + 1.17, prev)
        if (level >= 3) add('bar', t + 1.17, lanes[other], 0.38)
        trail(t + 1.12, 5, x)
        if (level >= 8) fish(t + 2.17, prev, 1.25, Math.PI)
        break
      case 'rush':
        trail(t, 4, start, x, 0.25)
        add('bar', t + 1, start, 0.38)
        fish(t + 1, other)
        trail(t + 1, 5, x)
        fish(t + 1.99, prev, 0.88, Math.PI * 0.26)
        fish(t + 1.99, other, 0.88, Math.PI * 1.14)
        break
    }
    last = pattern
    t += gap
  }
  trail(t, 5, lanes[slot], 0)
  items.sort((a, b) => a.d - b.d)
  const coinCount = items.reduce((n, it) => n + Number(it.kind === 'coin'), 0)
  return {
    race,
    world,
    seed,
    speed,
    length: Math.round((t + 1.98) * speed),
    items,
    coinCount,
    target: Math.ceil(coinCount * (daily ? 0.64 : 0.5 + level * 0.006)),
    bend: 0.56 + level * 0.024,
  }
}
