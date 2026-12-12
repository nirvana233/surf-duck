// Reproducible input stress scenarios. These are not predictions about users.
import { Run, gemCount } from '../src/game/run'
import { stages, jumpBeat, rampBeat } from '../src/game/levels'
import { randomSource } from '../src/game/course'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { mission, WORLD_NAMES, PER_WORLD } from '../src/game/levels'
import { playRoute } from './pilot'

type Parameters = {
  dt?: number
  seed?: number
  omit?: number
  hold?: number
  fork?: boolean
  noJump?: boolean
}
function play(level: number, opt: Parameters = {}) {
  const run = new Run({ mode: 'level', level }),
    stage = stages[level - 1]
  const dt = opt.dt ?? 0.1
  const rand = randomSource((opt.seed ?? 0) + level * 631442)
  const dev = () => (rand() + rand() + rand() + rand() - 2) * Math.sqrt(3)
  const stress = typeof opt.seed === 'number'
  let lock = 0
  const cues = stage.beats.flatMap(([at, row, turn], i) => {
    let column = row.search(/[A-Z]/),
      kind = row[column]
    if (opt.fork && row.includes(':')) {
      column = row.indexOf(':')
      kind = ':'
      turn = undefined
    }
    const miss = opt.omit === i || (stress && rand() < 0.067)
    const dx = stress ? 0.55 * dev() : 0
    const lag = stress ? 0.26 + 0.115 * dev() : 0
    const lagJump = stress ? 0.05 + 0.128 * dev() : 0
    const ignoreJump = stress && rand() < 0.11
    const start = Math.max(lock, at - 0.9) + lag
    lock = at + (rampBeat(kind) ? 0.92 : 0.12)
    // Aim midway between the crests. Lead by half an input sample when
    // testing coarse updates so the nearest tick can be used for takeoff.
    const lead = kind === 'Y' ? 0.47 + 0.6 * dt : 'ST'.includes(kind) && dt > 0.15 ? 0.52 : 0.45
    const cue = {
      start,
      x: (column - 1) * 2.88 + dx,
      miss,
      at,
      release: !ignoreJump && jumpBeat(kind) ? at - lead + lagJump : Infinity,
    }
    if (!turn) return [cue]
    return [
      cue,
      { start: at + Math.max(0.05, lag), x: cue.x + turn * 2.88, miss, at: at + 0.63, release: Infinity },
    ]
  })
  let i = 0,
    arrival = Infinity,
    limit = Infinity,
    recovery = -Infinity,
    rescueJump = Infinity
  while (run.outcome === 'racing' && run.age < 100) {
    if (opt.hold !== undefined) run.aim(opt.hold)
    else {
      while (i < cues.length && cues[i].start <= run.nominal) {
        const cue = cues[i++]
        if (cue.miss) continue
        run.aim(cue.x)
        arrival = cue.release
        limit = cue.at - 0.01
      }
      if (!opt.noJump && run.nominal >= arrival && run.nominal < limit) {
        run.jump()
        arrival = Infinity
      }
      // If a blue pad was missed, react to the second shoal by jumping.
      // This is a real input. No changes to the player's position or health.
      if (run.rescueAt > recovery) {
        recovery = run.rescueAt
        if (!stress || rand() >= 0.11)
          rescueJump = recovery - 0.47 - 0.5 * dt + (stress ? 0.05 + 0.128 * dev() : 0)
      }
      if (!opt.noJump && run.nominal >= rescueJump) {
        run.jump()
        rescueJump = Infinity
      }
    }
    run.advance(dt)
    run.feedback.length = 0
  }
  return run
}
const n = Number(process.argv[2] ?? 300)
const samples = []
let clean = 0,
  omitted = 0,
  oneLife = 0,
  suddenLoss = 0
for (let level = 1; level <= 24; level++) {
  let fall = 0,
    perfect = 0
  const stage = stages[level - 1]
  for (let step = 1; step <= 24; step++) {
    const dt = step * 0.01
    const r = play(level, { dt })
    assert.equal(r.stars, 3, 'route ' + level + '/' + step)
    assert.equal(gemCount(r.gems), 3, 'diamond ' + level + '/' + step)
    ++clean
    for (let omit = 0; omit < stage.beats.length; omit++) {
      const test = play(level, { dt, omit })
      const lethal = test.maxLives === 1 && test.hits === 1
      if (lethal) suddenLoss++
      assert.equal(test.outcome, lethal ? 'fail' : 'clear', 'miss ' + level + '/' + step + '/' + omit)
      assert.ok(test.hits <= 1, 'damage ' + level + '/' + step + '/' + omit)
      if (test.hits) ++oneLife
      omitted++
    }
  }
  const edge = []
  // Check every centimetre, including slivers between the coin and hit radii.
  for (let k = -396; k <= 396; k++)
    if (play(level, { hold: k / 100 }).outcome === 'clear') edge.push(k / 100)
  assert.deepEqual(edge, [], 'fixed target clears ' + level)
  assert.equal(play(level, { noJump: true, dt: 0.05 }).outcome, 'fail', 'no jump needed in ' + level)
  const alternate = play(level, { fork: true, dt: 0.12 })
  assert.equal(alternate.outcome, 'clear', 'alternative ' + level)
  for (let seed = 0; seed < n; seed++) {
    const r = play(level, { seed })
    fall += Number(r.outcome === 'fail')
    perfect += Number(r.stars === 3)
  }
  if (process.env.SAVE_GUIDE) {
    assert.equal(n, 300)
    const { run } = playRoute({ mode: 'level', level }, 0.05)
    samples.push({
      id: level,
      name: stage.name,
      world: WORLD_NAMES[run.course.world],
      area: run.course.world,
      tip: stage.tip,
      task: mission(stage),
      boss: stage.health || 0,
      bonus: level % PER_WORLD === PER_WORLD - 1,
      hearts: run.maxLives,
      seconds: Math.round(run.age),
      distance: run.course.length,
      won: n - fall,
      perfect,
    })
  }
  console.log(
    level,
    stage.name,
    'constant x wins:',
    edge.length,
    n
      ? 'sim stress clear ' +
          Math.round(100 * (1 - fall / n)) +
          '% 3 stars ' +
          Math.round((100 * perfect) / n) +
          '%'
      : '',
  )
}
console.log({ clean, omitted, oneLife, suddenLoss, stress: 24 * n })
if (process.env.SAVE_GUIDE) {
  writeFileSync(
    'public/stage-samples.js',
    '// Generated by npm run guide:data\nexport const trials = ' +
      n +
      '\nexport const levels = ' +
      JSON.stringify(samples, null, 2) +
      '\n',
  )
}
