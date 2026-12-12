import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { makeCourse, type Item, type ItemKind } from '../src/game/course'
import { Run } from '../src/game/run'
import { LANE, TWIN_OFFSET } from '../src/game/flight'
import { stageHearts, stages, SECOND_SHOAL } from '../src/game/levels'
import { instruction } from '../src/game/coach'
import { View } from '../src/render/view'
import { plan } from './pilot'

function single(kind: ItemKind, lead = 0.45) {
  const r = new Run({ mode: 'level', level: 3 })
  r.speed = r.course.speed
  const item: Item = {
    kind,
    used: false,
    d: r.speed * lead,
    y: 0.45,
    x: 0,
    swing: 0,
    phase: 0,
  }
  r.course.items = [item]
  return { r, item }
}

test('clean jumps trigger once and slide below the screen in both portrait and landscape', () => {
  for (const kind of ['puffer', 'bar', 'vortex', 'breaker', 'spinner'] as const) {
    const { r, item } = single(kind)
    if (kind === 'spinner') item.swing = 3.2
    const v = new View()
    r.jump()
    r.advance(0.51)
    assert.equal(r.flying, true)
    assert.ok(item.passed, kind)
    assert.equal(item.used, false)
    for (const [w, h] of [
      [320, 930],
      [390, 844],
      [360, 640],
      [768, 1024],
      [1280, 720],
    ]) {
      v.resize(w, h)
      v.update(r, 1 / 60)
      assert.equal(v.visible(item, item.d - r.distance), true)
      // Even the far end of a pole with its centre behind the rider must not pop.
      for (let d = 0; d >= -14; d -= 0.05) {
        const edge = v.point(0, 1.8, d + (kind === 'spinner' ? 3 : 0))
        if (edge.y < h) assert.ok(v.visible(item, d), kind + ' ' + w + 'x' + h + ' ' + d)
      }
      assert.equal(v.visible(item, -14), false)
    }
    r.advance(1.7)
    assert.equal(r.firstVisible, 1)
    assert.equal(r.perfects, 1)
    assert.equal(r.bonuses, 45)
    assert.equal(r.hits, 0)
    assert.equal(r.feedback.filter((f) => f.kind === 'perfect').length, 1)
  }
})

test('pads keep moving, while collected and broken objects leave the scene', () => {
  for (const kind of ['booster', 'ramp'] as const) {
    const { r, item } = single(kind)
    r.advance(0.55)
    assert.ok(item.passed)
    assert.ok(!item.used)
    assert.equal(r.feedback.filter((e) => e.kind === (kind === 'ramp' ? 'launch' : 'fever')).length, 1)
  }
  for (const kind of ['coin', 'chest', 'gem', 'puffer', 'bar'] as const) {
    const { r, item } = single(kind)
    r.boost = 1
    r.advance(0.63)
    assert.equal(item.used, true)
    assert.equal(new View().visible(item, 0), false)
  }
})

test('a pole seam cannot grant two perfects or double damage', () => {
  for (const jump of [false, true]) {
    const { r, item } = single('bar')
    r.course.items.push({ ...item, x: LANE })
    r.targetX = r.x = LANE / 2
    if (jump) r.jump()
    r.advance(1.5)
    assert.equal(r.perfects, Number(jump))
    assert.equal(r.hits, Number(!jump))
  }
})

test('a twin wave has an early and late boundary and rewards a single well timed jump', () => {
  for (const lead of [0.18, 0.47, 0.72]) {
    const { r, item } = single('breaker', lead - TWIN_OFFSET)
    item.crest = 'first'
    r.course.items.push({ ...item, crest: 'second', d: r.speed * (lead + TWIN_OFFSET) })
    r.jump()
    r.advance(1)
    const clean = lead === 0.47
    assert.equal(r.hits, Number(!clean))
    assert.equal(r.lastMistake, clean ? undefined : lead < 0.3 ? 'late' : 'early')
    assert.equal(r.feedback.filter((e) => e.kind === 'double').length, Number(clean))
    if (clean) {
      assert.equal(r.perfects, 2)
      assert.equal(r.bonuses, 90)
      assert.ok(r.course.items.every((it) => it.passed && !it.used))
    }
  }
})

test('each side hoop needs real airborne steering and the takeoff is never automatic steering', () => {
  let cuts = 0
  for (const [idx, stage] of stages.entries()) {
    const race = { mode: 'level' as const, level: idx + 1 }
    for (const [time, row, turn] of stage.beats) {
      if (!turn) continue
      cuts++
      const x = (row.search(/[RA]/) - 1) * LANE
      for (const steer of [false, true]) {
        const r = new Run(race)
        r.speed = r.course.speed
        r.x = r.targetX = x
        r.distance = (time - 0.15) * r.speed
        r.advance(0.32)
        assert.ok(r.trick)
        assert.equal(r.targetX, x)
        if (steer) r.aim(x + turn * LANE)
        r.advance(0.82)
        assert.equal(r.rings, Number(steer), idx + 1 + ' ' + time)
        if (row.includes('A')) assert.equal(!!r.gems, steer)
      }
    }
  }
  assert.ok(cuts >= 30)
})

test('one-heart sprints end on the first real hit, retrying another mode restores its lives', () => {
  assert.deepEqual(
    stages.flatMap((s, i) => (stageHearts(s) === 1 ? [i + 1] : [])),
    [16, 21],
  )
  for (let level = 1; level <= 24; level++) {
    const r = new Run({ mode: 'level', level })
    const lives = level <= 2 ? 3 : [16, 21].includes(level) ? 1 : 2
    assert.equal(r.lives, lives)
    r.advance(80)
    assert.equal(r.outcome, 'fail')
    assert.equal(r.hits, lives)
    assert.equal(r.lives, 0)
  }
  for (const r of [new Run({ mode: 'daily', day: '20261212' }), new Run({ mode: 'endless' })]) {
    assert.equal(r.maxLives, 3)
  }
})

test('every second shoal can be jumped on the recovery cue even after missing the blue pad', () => {
  let recoveries = 0
  for (const level of [5, 11, 17, 23]) {
    const race = { mode: 'level' as const, level }
    const c = makeCourse(race)
    for (const b of c.items.filter((it) => it.kind === 'booster')) {
      const at = b.d / c.speed
      const second = c.items.filter(
        (it) => it.kind === 'puffer' && Math.abs(it.d / c.speed - at - SECOND_SHOAL) < 0.16,
      )
      assert.ok(second.length > 0)
      for (const lag of [0.21, 0.27, 0.32]) {
        const r = new Run(race)
        r.distance = b.d - 1.4
        r.speed = c.speed
        r.x = r.targetX = b.x === 0 ? -LANE : 0
        let jump = Infinity
        while (r.nominal < at + 2.32 && r.outcome === 'racing') {
          if (instruction(r, false, false, false).includes('漏踩') && jump === Infinity)
            jump = r.age + lag
          if (r.age >= jump) {
            r.jump()
            jump = NaN
          }
          r.advance(1 / 60)
        }
        assert.equal(r.giant, false)
        assert.equal(r.jumps, 1, 'no rescue cue at ' + level + '/' + at)
        assert.ok(r.hits <= 1, level + '/' + at + ' lag ' + lag)
        recoveries++
      }
    }
  }
  assert.equal(recoveries, 42)
})

test('chasing the nearest coin without ever jumping no longer clears a stage', () => {
  for (let level = 1; level <= stages.length; level++) {
    const run = new Run({ mode: 'level', level })
    while (run.outcome === 'racing' && run.age < 100) {
      const coin = run.course.items
        .slice(run.firstVisible)
        .find((it) => it.kind === 'coin' && it.d > run.distance + run.course.speed * 0.06)
      if (coin) run.aim(coin.x)
      run.advance(0.12)
      run.feedback.length = 0
    }
    assert.equal(run.outcome, 'fail', 'no jumps on ' + level)
  }
})

test('the twin wave cue is actionable through the speed changes at 20–144 Hz', () => {
  let cues = 0
  const rates = [20, 24, 25, 30, 40, 45, 50, 60, 72, 90, 100, 120, 144]
  const delays = [0.17, 0.18, 0.19, 0.2, 0.25, 0.27, 0.3, 0.31, 0.32, 0.33, 0.34]
  for (const fps of rates) {
    for (const delay of delays) {
      for (let level = 13; level <= 24; level++) {
        const r = new Run({ mode: 'level', level })
        const ys = stages[level - 1].beats.filter(([, row]) => row.includes('Y'))
        let press = Infinity,
          previous = -1
        while (r.outcome === 'racing' && r.age < 70) {
          const { lane, jump } = plan(r)
          r.aim(lane * LANE)
          const twin = ys.find(([at]) => Math.abs(at - r.nominal) < 0.88)
          if (twin && twin[0] !== previous && instruction(r, false, false, false).includes('双浪来了')) {
            press = r.age + delay
            previous = twin[0]
            cues++
          }
          if (r.age >= press) {
            r.jump()
            press = Infinity
          }
          if (!twin && jump && !r.flying) r.jump()
          r.advance(1 / fps)
          r.feedback.length = 0
        }
        assert.equal(
          r.hits,
          0,
          level + ' @' + fps + 'Hz, delay ' + delay + ' ' + r.lastCrash + ' ' + r.lastMistake,
        )
      }
    }
  }
  const pairs = stages.flatMap((stage) => stage.beats.filter(([, row]) => row.includes('Y')))
  assert.equal(cues, pairs.length * rates.length * delays.length)
})
