import { SKINS } from '../art/duck-palettes'
import { LEVELS, clamp } from './course'
import type { Run } from './run'

export const STORAGE_KEY = 'surf-duck:v1'
export const DAILY_BONUS = 60
export const COLLECTION_BONUS = 45
export type RecordBook = { score: number; stars: number; gems: number }
export type Profile = {
  coins: number
  skin: number
  owned: number[]
  levels: RecordBook[]
  current: number
  daily: { day: string; score: number; claimed: boolean }
  endless: { score: number; metres: number }
  sound: boolean
  music: boolean
  muted: boolean
  vibrate: boolean
  reduced: boolean
  starts: number
  tutored: boolean
  quality: number
}

const n = (v: unknown, m = 1e9) => (Number.isSafeInteger(v) ? clamp(v as number, 0, m) : 0)
const bool = (v: unknown, fallback = false) => (typeof v === 'boolean' ? v : fallback)
export function hydrate(data: unknown = {}, reduce = false): Profile {
  const raw = (data && typeof data === 'object' ? data : {}) as Partial<Profile>
  const owned = SKINS.map((_, i) => i).filter(
    (i) => i === 0 || (Array.isArray(raw.owned) && raw.owned.includes(i)),
  )
  const levels = Array.from({ length: LEVELS }, (_, i) => ({
    stars: n(raw.levels?.[i]?.stars, 3),
    gems: n(raw.levels?.[i]?.gems, 7),
    score: n(raw.levels?.[i]?.score),
  }))
  const unlocked = lastOpen(levels)
  const skin = n(raw.skin)
  const current = n(raw.current, unlocked)
  return {
    coins: n(raw.coins),
    skin: owned.includes(skin) ? skin : 0,
    owned,
    levels,
    current: current || unlocked,
    daily: {
      day: typeof raw.daily?.day === 'string' && /^\d{8}$/.test(raw.daily.day) ? raw.daily.day : '',
      score: n(raw.daily?.score),
      claimed: bool(raw.daily?.claimed),
    },
    endless: { score: n(raw.endless?.score), metres: n(raw.endless?.metres) },
    sound: bool(raw.sound, true),
    music: bool(raw.music, true),
    muted: bool(raw.muted),
    vibrate: bool(raw.vibrate, true),
    reduced: bool(raw.reduced, reduce),
    starts: n(raw.starts),
    tutored: bool(raw.tutored),
    quality: n(raw.quality, 2),
  }
}
export function lastOpen(levels: RecordBook[]) {
  const idx = levels.findIndex((l) => l.stars === 0)
  return idx < 0 ? LEVELS : idx + 1
}
export function readProfile() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    return hydrate(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'), reduced)
  } catch {
    return hydrate({}, reduced)
  }
}
export function persist(profile: Profile): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile))
    return true
  } catch {
    return false
  } // Private WebViews can block storage. Continue in memory.
}
export function equip(p: Profile, idx: number) {
  const entry = SKINS[idx]
  if (!entry) return false
  if (!Number.isInteger(idx)) return false
  if (!p.owned.includes(idx)) {
    if (p.coins < entry.price) return false
    p.coins -= entry.price
    p.owned.push(idx)
  }
  p.skin = idx
  return true
}
export type Reward = ReturnType<typeof settle>
// Called once, as the simulation transitions to a terminal state.
export function settle(p: Profile, run: Run) {
  if (run.outcome === 'racing') throw new Error('A running race cannot be settled.')
  const { race } = run.course
  let previous = 0,
    bonus = 0
  let collection = 0
  if (race.mode === 'level' && !run.guest) {
    const entry = p.levels[race.level - 1]
    previous = entry.score
    entry.score = Math.max(entry.score, run.score)
    entry.stars = Math.max(entry.stars, run.stars)
    if (run.stars > 0) {
      const before = entry.gems
      collection = entry.gems |= run.gems
      if (before !== 7 && collection === 7) bonus = COLLECTION_BONUS
      p.current = Math.min(LEVELS, race.level + 1)
    }
  } else if (race.mode === 'daily') {
    if (race.day > p.daily.day) p.daily = { day: race.day, score: 0, claimed: false }
    if (race.day === p.daily.day) {
      previous = p.daily.score
      p.daily.score = Math.max(previous, run.score)
    }
    if (run.stars > 0 && !p.daily.claimed && p.daily.day === race.day) {
      bonus = DAILY_BONUS
      p.daily.claimed = true
    }
  } else if (race.mode === 'endless') {
    previous = p.endless.score
    p.endless.score = Math.max(previous, run.score)
    p.endless.metres = Math.max(p.endless.metres, run.metres)
  }
  p.coins += run.coins + bonus
  return {
    previous,
    bonus,
    collection,
    earned: run.coins + bonus,
    record: !run.guest && run.score > previous,
  }
}
