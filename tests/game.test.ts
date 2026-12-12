import { test } from 'node:test'
import assert from 'node:assert/strict'
import { playRoute } from './pilot'
import {
  dayStamp,
  itemX,
  LEVEL_NAMES,
  LEVELS,
  makeCourse,
  PLAYER_LIMIT,
  WORLD_NAMES,
  type Item,
} from '../src/game/course'
import { DASH_TIME, ENERGY, Run, STEP, CHEST_COINS } from '../src/game/run'
import { DAILY_BONUS, COLLECTION_BONUS, equip, hydrate, lastOpen, settle } from '../src/game/profile'
import { View } from '../src/render/view'
import { firstJumpWindow } from '../src/game/coach'

function item(kind: Item['kind'], d: number, x = 0, y = 0.82): Item {
  return { kind, d, x, y, swing: 0, phase: 0, used: false }
}
function sandbox(...items: Item[]) {
  const run = new Run({ mode: 'level', level: 1 })
  run.course.items = items
  return run
}
function simulate(mark: number, days = 0) {
  return playRoute(
    days
      ? { mode: 'daily', day: dayStamp(Date.UTC(2026, 11, 1 + days)) }
      : { mode: 'level', level: mark },
    0.12,
  )
}

test('24 complete courses, deterministic inputs, bounded objects and viable routes', () => {
  assert.equal(LEVEL_NAMES.length, LEVELS)
  for (let level = 1; level <= LEVELS; level++) {
    const { run, issues } = simulate(level)
    const c = run.course
    const fresh = makeCourse(c.race)
    assert.equal(c.coinCount, c.items.filter((o) => o.kind === 'coin').length)
    assert.ok(c.world >= 0 && c.world < WORLD_NAMES.length)
    assert.ok(c.target > 0 && c.target <= c.coinCount)
    assert.ok(c.items.every(({ d }, i) => d < c.length - 1 && (i === 0 || d >= c.items[i - 1].d)))
    for (const it of c.items) assert.ok(Math.abs(itemX(it, it.d)) <= PLAYER_LIMIT)
    assert.equal(fresh.items.length, c.items.length)
    assert.ok(fresh.items.every((o) => !o.used))
    assert.deepEqual(issues, [])
    // Forks put coins on mutually exclusive lines. Chests give real currency
    // without creating a second set of physical coin pickups.
    const picked = c.items.filter((o) => o.kind === 'coin' && o.used).length
    assert.equal(run.coins, picked + CHEST_COINS * run.chests)
    assert.ok(picked >= 0.74 * c.coinCount, 'unreachable coin trail in ' + level)
    assert.equal(run.gems, 7)
    assert.ok(c.items.every((o) => !['gem', 'ring', 'chest'].includes(o.kind) || o.used))
    assert.equal(run.stars, 3)
    assert.equal(run.distance, c.length)
    assert.equal(run.progress, 1)
    assert.ok(run.age > 20 && run.age < 55)
  }
})
test('daily rollover at 00:00 UTC+8, including New Year', () => {
  assert.equal(dayStamp(Date.UTC(2026, 11, 31, 15, 59, 59)), '20261231')
  assert.equal(dayStamp(Date.UTC(2026, 11, 31, 16)), '20270101')
  assert.deepEqual(
    makeCourse({ mode: 'daily', day: '20270101' }),
    makeCourse({ mode: 'daily', day: '20270101' }),
  )
  assert.notDeepEqual(
    makeCourse({ mode: 'daily', day: '20270101' }).items,
    makeCourse({ mode: 'daily', day: '20270102' }).items,
  )
})
test('one year of daily challenges can be completed perfectly', () => {
  for (let i = 1; i <= 366; i++) {
    const { run } = simulate(0, i)
    assert.equal(run.stars, 3)
    assert.equal(run.coins, run.course.coinCount)
  }
})
test('same simulation across different drawing frame rates', () => {
  const frames = [30, 60, 75, 120, 144].map((fps) => {
    const r = new Run({ mode: 'level', level: 1 })
    for (let n = 0; n < fps * 11; n++) {
      if (n === 3 * fps) r.aim(-2.85)
      if (n === 6 * fps) r.aim(0)
      if (n === 7 * fps) r.jump()
      r.advance(1 / fps)
    }
    return [r.distance, r.coins, r.score, r.feedback.map((e) => e.kind)]
  })
  for (const f of frames) assert.deepEqual(f, frames[0])
})
test('linear movement clamps at both rails and cannot cross the course boundary', () => {
  const r = sandbox()
  r.aim(-56)
  r.advance(0.76)
  assert.ok(r.x <= -3.9 && r.x >= -PLAYER_LIMIT)
  r.aim(55)
  r.advance(0.08)
  assert.ok(r.x < 0)
  r.advance(0.92)
  assert.ok(r.x <= PLAYER_LIMIT && r.x >= 3.9)
})
test('a tap cleanly clears each kind of obstacle and holding still costs a life', () => {
  for (const kind of ['bar', 'puffer'] as const) {
    const moving = sandbox(item(kind, 10)),
      idle = sandbox(item(kind, 10))
    moving.advance(0.59)
    moving.jump()
    moving.advance(0.78)
    idle.advance(1.37)
    assert.equal(moving.hits, 0)
    assert.equal(moving.perfects, 1)
    assert.equal(idle.lives, 2)
    assert.equal(idle.perfects, 0)
  }
})
test('following the first jump cue with a human reaction delay reliably clears the bar', () => {
  for (const fps of [20, 30, 60, 120])
    for (const ms of [140, 230, 400, 525, 630]) {
      const r = new Run({ mode: 'level', level: 1 })
      while (r.age < 9 && !firstJumpWindow(r)) r.advance(1 / fps)
      assert.ok(firstJumpWindow(r))
      // An earlier hit slows the player down, so a fixed-time cue would fail.
      assert.equal(r.hits, 1)
      r.advance(ms / 1000)
      r.jump()
      r.advance(1.1)
      assert.equal(r.perfects, 1, 'fps=' + fps + ' delay=' + ms)
      assert.equal(r.hits, 1)
    }
})
test('finishing an old daily run cannot overwrite the current day', () => {
  const p = hydrate({ daily: { day: '20270101', score: 200, claimed: false } })
  assert.equal(settle(p, simulate(0, 1).run).bonus, 0)
  assert.deepEqual(p.daily, { day: '20270101', score: 200, claimed: false })
})
test('single pickup credit, burst vacuums far coins and smashes obstacles', () => {
  const items = Array.from({ length: ENERGY }, (_, i) => item('coin', i + 1))
  const run = sandbox(...items, item('coin', 24, -2.89), item('bar', 26), item('puffer', 32))
  run.advance(2.76)
  assert.ok(run.boost > 0 && run.boost <= DASH_TIME)
  assert.equal(run.coins, ENERGY + 1)
  assert.equal(run.feedback.filter((e) => e.kind === 'smash').length, 2)
  assert.equal(run.hits, 0)
  run.advance(6)
  assert.equal(run.inBurst, false)
  assert.equal(run.coins, ENERGY + 1)
})
test('repeated collisions have grace time, game over cancels motion, retry is clean', () => {
  const run = sandbox(item('puffer', 5), item('puffer', 6), item('puffer', 38), item('puffer', 75))
  run.advance(1.24)
  assert.equal(run.lives, 2)
  run.advance(20)
  assert.equal(run.outcome, 'fail')
  assert.equal(run.stars, 0)
  assert.equal(run.feedback.filter((e) => e.kind === 'fail').length, 1)
  const old = run.distance
  run.advance(10)
  run.jump()
  assert.equal(run.distance, old)
  assert.equal(run.jumps, 0)
  const newRun = new Run(run.course.race)
  assert.equal(newRun.lives, 3)
  assert.equal(newRun.coins, 0)
})
test('ramp sends player high enough for a bonus ring, without double jumping', () => {
  const r = sandbox(item('ramp', 10, 0, 0), item('ring', 17.2, 0, 3.32))
  r.advance(1.27)
  assert.ok(r.flying && r.trick)
  r.jump()
  assert.equal(r.jumps, 0)
  r.advance(1)
  assert.equal(r.charge, 4)
  assert.ok(r.feedback.some((e) => e.kind === 'land'))
})
test('invalid storage is sanitized; locked outfits cannot be equipped or charged twice', () => {
  for (const bad of [{}, 3, null, 'x', { quality: 'auto', levels: [null] }]) {
    assert.equal(lastOpen(hydrate(bad).levels), 1)
  }
  const p = hydrate({ owned: [-1, '0', 0, 0, 61], coins: 119, skin: 4, current: 24 })
  assert.deepEqual(p.owned, [0])
  assert.equal(p.skin, 0)
  assert.equal(p.current, 1)
  assert.equal(equip(p, 1), false)
  assert.equal(equip(p, 61), false)
  assert.equal(p.coins, 119)
  p.coins++
  assert.ok(equip(p, 1))
  assert.equal(p.coins, 0)
  assert.ok(equip(p, 0) && equip(p, 1))
  assert.deepEqual(p.owned, [0, 1])
  assert.equal(p.coins, 0)
  assert.deepEqual(p, hydrate(JSON.parse(JSON.stringify(p))))
})
test('retries retain best stars and score; only clear events unlock the next course', () => {
  const p = hydrate()
  const r = new Run({ mode: 'level', level: 1 })
  assert.throws(() => settle(p, r))
  r.advance(60)
  assert.equal(r.outcome, 'fail')
  settle(p, r)
  assert.equal(lastOpen(p.levels), 1)
  const clear = simulate(1).run
  settle(p, clear)
  assert.equal(lastOpen(p.levels), 2)
  assert.equal(p.current, 2)
  const last = new Run({ mode: 'level', level: 1 })
  last.advance(60)
  const again = settle(p, last)
  assert.equal(again.record, false)
  assert.equal(p.levels[0].stars, 3)
  assert.equal(p.levels[0].score, clear.score)
  assert.equal(p.coins, clear.coins + r.coins + last.coins + COLLECTION_BONUS)
})
test('daily bonus applies once on first clear, never on failure', () => {
  const p = hydrate()
  const fail = new Run({ mode: 'daily', day: '20261202' })
  fail.advance(60)
  assert.equal(fail.outcome, 'fail')
  assert.equal(settle(p, fail).bonus, 0)
  assert.equal(settle(p, simulate(0, 1).run).bonus, DAILY_BONUS)
  assert.equal(settle(p, simulate(0, 1).run).bonus, 0)
  assert.equal(settle(p, simulate(0, 2).run).bonus, DAILY_BONUS)
  assert.equal(lastOpen(p.levels), 1)
})
test('the chase camera keeps landing points inside all supported aspect ratios', () => {
  const v = new View()
  for (const [w, h] of [
    [320, 640],
    [375, 812],
    [412, 920],
    [800, 1012],
    [1366, 768],
    [914, 390],
  ]) {
    v.resize(w, h)
    for (let level = 1; level <= LEVELS; level++) {
      const r = new Run({ mode: 'level', level })
      for (let t = 0; t < r.course.length; t += 5) {
        r.x = PLAYER_LIMIT * Math.sin(t)
        r.distance = t
        v.update(r, STEP)
        const p = v.point(r.x, 0, 0),
          f = v.point(r.x, 0, 6)
        assert.ok(p.x > 0 && p.x < w && p.y < h * 0.84 && f.y < p.y)
        assert.ok(Math.abs(v.road(0)) < 0.001)
      }
    }
  }
})

test('dash expiry gives a half-second of protection, then restores normal collisions', () => {
  const r = sandbox(item('puffer', 2.2), item('bar', 12))
  r.speed = r.course.speed * 1.38
  r.boost = 0.03
  r.advance(0.25)
  assert.equal(r.inBurst, false)
  assert.equal(r.hits, 0)
  assert.ok(r.guard > 0)
  r.advance(0.92)
  assert.equal(r.hits, 1)
})
