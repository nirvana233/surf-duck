import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { type Item, itemX, LEVELS, makeCourse, PER_WORLD } from '../src/game/course'
import { firstJumpWindow, instruction } from '../src/game/coach'
import { stages } from '../src/game/levels'
import { LANE } from '../src/game/flight'
import { obstacle, rodAngle } from '../src/game/hazards'
import { Run, CHEST_COINS, GIANT_TIME, DASH_TIME } from '../src/game/run'
import { COLLECTION_BONUS, hydrate, settle } from '../src/game/profile'
import { plan, playRoute } from './pilot'

const object = (kind: Item['kind'], d: number, x = 0, y = 0.84): Item => ({
  kind,
  d,
  x,
  y,
  used: false,
  phase: 0,
  swing: 0,
})
function scene(...objects: Item[]) {
  const r = new Run({ mode: 'level', level: 2 })
  r.course.items = objects
  r.speed = r.course.speed
  return r
}
test('24 unique authored lines and seven different objective types', () => {
  assert.equal(LEVELS, 24)
  assert.equal(new Set(stages.map((s) => JSON.stringify(s.beats))).size, 24)
  assert.equal(new Set(stages.map((s) => s.goal)).size, 7)
  for (let level = 1; level <= LEVELS; level++) {
    const c = makeCourse({ mode: 'level', level })
    const stage = c.stage!
    assert.equal(!!stage.health, level % PER_WORLD === 0)
    assert.equal(c.world, Math.floor((level - 1) / 6))
    if (stage.health) {
      assert.equal(stage.health, c.world + 2)
      assert.equal(c.items.filter((i) => i.kind === 'ring').length, stage.health + 1)
    }
    assert.deepEqual(
      c.items.filter((it) => it.kind === 'gem').map((it) => it.bit),
      [1, 2, 4],
    )
    for (const [idx, [at, line]] of stage.beats.entries()) {
      assert.equal(line.length, 3)
      assert.match(line, /^[OGJDARBFCSTWHVKY.fmb#<>xsv:]+$/)
      const turn = stage.beats[idx][2]
      if (turn) {
        assert.match(line, /[RA]/)
        assert.ok(Math.abs(line.search(/[RA]/) - 1 + turn) <= 1)
      }
      assert.equal(line.match(/[A-Z]/g)?.length, 1)
      assert.ok(!idx || at > stage.beats[idx - 1][0])
    }
    const idle = new Run(c.race)
    idle.advance(60)
    assert.equal(idle.outcome, 'fail')
  }
})
test('a boss needs actual rings, survives two misses, and can be beaten on the spare ring', () => {
  for (const level of [6, 12, 18, 24])
    for (const miss of [0, 1, 2]) {
      const r = new Run({ mode: 'level', level })
      // Remove the first N scoring hoops but keep all obstacles and takeoffs.
      for (const it of r.course.items.filter((i) => i.kind === 'ring').slice(0, miss)) it.used = true
      const events: string[] = []
      while (r.outcome === 'racing' && r.age < 70) {
        const { lane, jump } = plan(r)
        r.aim(lane * LANE)
        if (jump && !r.flying) r.jump()
        r.advance(1 / 30)
        events.push(...r.feedback.map((e) => e.kind))
        r.feedback.length = 0
      }
      const escaped = miss === 2
      assert.equal(r.outcome, escaped ? 'fail' : 'clear')
      assert.equal(r.bossEscaped, escaped)
      assert.equal(r.bossHealth, Number(escaped))
      assert.equal(r.stars, escaped ? 0 : 3 - miss)
      assert.equal(events.filter((e) => e === 'strike').length, r.course.stage!.health! - Number(escaped))
      assert.equal(events.filter((e) => e === 'ko').length, Number(!escaped))
      if (!escaped) assert.equal(r.hits, 0)
    }
})
test('tall buoys and arms require steering while a clean tap clears a crest, a pool and a rotating pole', () => {
  for (const kind of ['tentacle', 'bumper', 'breaker', 'vortex', 'spinner'] as const) {
    const r = scene(object(kind, 5.5))
    r.jump()
    r.advance(0.9)
    assert.equal(r.hits, Number(kind === 'tentacle' || kind === 'bumper'))
    const side = scene(object(kind, 5.5))
    side.x = side.targetX = 3.96
    side.advance(0.9)
    assert.equal(side.hits, Number(kind === 'breaker'))
  }
  const r = scene(object('vortex', 4.5))
  r.x = r.targetX = 1.65
  r.advance(0.12)
  assert.ok(r.x < 1.65)
})
test('moving doors and spinner collision match the rendered endpoints', () => {
  const rod = { ...object('spinner', 40), swing: Math.PI, phase: Math.PI / 2 }
  assert.equal(rodAngle(rod, 40, 14), Math.PI / 2)
  assert.equal(obstacle(rod, 0, 2.3, 14, false), -1)
  rod.phase = 0
  assert.ok(obstacle(rod, 0, 2.3, 14, false) > 0)
  assert.ok(obstacle(rod, 0, 3.85, 14, false) < 0)
  const gate = { ...object('bumper', 25), swing: 2.57 }
  assert.equal(itemX(gate, 0), 2.57)
  assert.equal(itemX(gate, 25), 0)
  assert.ok(itemX(gate, 14) > 0 && itemX(gate, 14) < 2.57)
})
test('a blue pad launches three fish with one impact, then protection expires', () => {
  const r = scene(
    object('booster', 3),
    ...[-LANE, 0, LANE].map((x) => object('puffer', 14, x)),
    object('chest', 19),
    object('puffer', 62),
  )
  r.advance(1.6)
  assert.equal(r.giant, true)
  assert.equal(r.boostTime, GIANT_TIME)
  assert.equal(r.smashes, 3)
  assert.equal(r.feedback.filter((e) => e.kind === 'smash').length, 1)
  assert.equal(r.feedback.filter((e) => e.kind === 'flung').length, 3)
  assert.equal(r.coins, CHEST_COINS)
  r.advance(3.91)
  assert.ok(!r.inBurst && !r.giant)
  assert.equal(r.boostTime, DASH_TIME)
  assert.equal(r.hits, 1)
})
test('diamonds need alignment or air time, rainbow doubles points but not currency', () => {
  const r = scene(
    { ...object('gem', 2, LANE), bit: 1 },
    { ...object('gem', 5, 0, 2.67), bit: 2 },
    object('coin', 6, -LANE),
  )
  r.boost = 1
  r.advance(0.81)
  assert.equal(r.coins, 1)
  assert.equal(r.gems, 0)
  const withGems = scene(object('coin', 3)),
    normal = scene(object('coin', 3))
  withGems.gems = 7
  normal.advance(0.52)
  withGems.advance(0.52)
  assert.equal(withGems.bonuses, 2 * normal.bonuses)
  assert.equal(withGems.coins, normal.coins)
})
test('diamond positions merge only on a clear, old profiles migrate, trial and repeated rewards are safe', () => {
  const old = hydrate({ levels: [{ stars: 2, score: 303 }], coins: 120, current: 2 })
  assert.deepEqual(old.levels[0], { stars: 2, score: 303, gems: 0 })
  const chart = () => playRoute({ mode: 'level', level: 1 }).run
  const half = chart()
  half.gems = 5
  assert.equal(settle(old, half).bonus, 0)
  assert.equal(old.levels[0].gems, 5)
  const failed = chart()
  failed.outcome = 'fail'
  assert.equal(settle(old, failed).bonus, 0)
  assert.equal(old.levels[0].gems, 5)
  const second = chart()
  second.gems = 2
  assert.equal(settle(old, second).bonus, COLLECTION_BONUS)
  assert.equal(old.levels[0].gems, 7)
  assert.equal(settle(old, chart()).bonus, 0)
  assert.deepEqual(hydrate(old), old)
  assert.equal(hydrate({ levels: [{ gems: -1 }] }).levels[0].gems, 0)
})
test('jump cues leave time to clear the white water at 20–144 Hz even near a boost boundary', () => {
  for (const fps of [20, 24, 30, 40, 45, 50, 60, 72, 90, 100, 120, 144]) {
    for (const ms of [100, 120, 350, 500, 525]) {
      for (let level = 13; level <= 24; level++) {
        const r = new Run({ mode: 'level', level })
        if (!r.course.items.some((it) => it.kind === 'breaker')) continue
        let press = Infinity,
          previous = -10
        while (r.outcome === 'racing' && r.age < 80) {
          const { lane, jump } = plan(r)
          r.aim(lane * LANE)
          const text = instruction(r, true, true, firstJumpWindow(r))
          if (text.includes('白浪来了') && r.age - previous > 0.86) {
            press = r.age + ms / 1000
            previous = r.age
          }
          if (r.age >= press) {
            r.jump()
            press = Infinity
          }
          const breaker = r.course.stage!.beats.some(
            ([at, row]) => Math.abs(at - r.nominal) < 0.9 && /[WH]/.test(row),
          )
          if (!breaker && jump && !r.flying) r.jump()
          r.advance(1 / fps)
          r.feedback.length = 0
        }
        assert.equal(r.hits, 0, `level ${level}, ${fps} Hz, ${ms}ms reaction`)
      }
    }
  }
})
