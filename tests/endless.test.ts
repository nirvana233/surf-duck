import { test } from 'node:test'
import assert from 'node:assert/strict'
import { steer } from './pilot'
import { makeCourse } from '../src/game/course'
import { Run, WAVE_BONUS } from '../src/game/run'
import { hydrate, settle } from '../src/game/profile'
import { challenge, shareCopy, rivalScore } from '../src/share'

const race = { mode: 'endless' } as const
test('300 continuous waves have viable routes, bounded object counts and monotonic totals', () => {
  const r = new Run(race)
  let plannedCoins = 0,
    travelled = 0
  const worlds = new Set<number>()
  for (let wave = 1; wave <= 300; wave++) {
    const c = r.course
    const t = r.age
    assert.equal(c.seed, makeCourse(race, wave).seed)
    assert.ok(c.items.length <= 128)
    assert.ok(c.speed >= 13 && c.speed <= 20)
    plannedCoins += c.coinCount
    travelled += c.length
    worlds.add(c.world)
    while (r.wave === wave && r.age - t < 45 && r.outcome === 'racing') {
      const before = r.score
      steer(r)
      r.feedback.length = 0
      r.advance(0.12)
      assert.ok(r.score >= before)
    }
    assert.equal(r.wave, wave + 1)
    assert.equal(r.hits, 0)
    assert.equal(r.coins, plannedCoins)
    assert.ok(r.metres >= travelled)
    assert.ok(r.feedback.some((e) => e.kind === 'wave'))
    assert.equal(r.outcome, 'racing')
  }
  assert.equal(worlds.size, 4)
  assert.ok(r.bonuses >= 300 * WAVE_BONUS + r.coins * 10)
  assert.equal(r.stars, 0)
  const copy = shareCopy(r, new URL('https://play.example.org/duck/'))
  assert.equal(rivalScore(challenge(new URL(copy.url).hash), race), r.score)
})
test('a wave change preserves lives and an airborne jump, then a bank stops the simulation', () => {
  const r = new Run(race)
  assert.equal(r.bank(), false)
  assert.equal(new Run({ mode: 'level', level: 1 }).bank(), false)
  r.hits = 1
  r.distance = r.course.length - 1
  r.speed = r.course.speed
  r.jump()
  r.advance(0.12)
  assert.equal(r.wave, 2)
  assert.equal(r.lives, 2)
  assert.ok(r.flying && r.height > 0 && r.jumpProgress < 0.2)
  assert.ok(r.bank())
  assert.equal(r.bank(), false)
  const score = r.score
  r.advance(40)
  assert.equal(r.score, score)
  const profile = hydrate()
  assert.equal(settle(profile, r).record, true)
  assert.equal(profile.endless.score, score)
  assert.equal(profile.endless.metres, r.metres)
  assert.equal(profile.current, 1)
  assert.deepEqual(profile, hydrate(profile))
})
test('endless mode also settles on losing the third heart', () => {
  const r = new Run(race),
    p = hydrate()
  r.advance(120)
  assert.equal(r.lives, 0)
  assert.equal(r.outcome, 'fail')
  assert.equal(r.bank(), false)
  assert.equal(settle(p, r).earned, r.coins)
})
