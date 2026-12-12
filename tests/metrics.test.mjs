import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregate } from '../tools/metrics.mjs'
import { stageReport } from '../tools/stage-metrics.mjs'
const start = Date.UTC(2026, 11, 12, 15, 59, 59)
const entry = (id, player, name, ms = 0, extra = {}) =>
  JSON.stringify({ id, player, name, at: start + ms, ...extra })

test('UTC+8 cutover, unique active players, retries, real share actions, mature D1 and D7', async () => {
  const records = [
    entry('a', 'p1', 'ready'),
    entry('b', 'p1', 'start', 0, { invited: true }),
    entry('c', 'p1', 'first_input'),
    entry('c', 'p1', 'first_input'),
    entry('d', 'p1', 'first_input'),
    entry('e', 'p2', 'start'),
    entry('g1', 'p2', 'gem'),
    entry('f1', 'p2', 'fever'),
    entry('s1', 'p2', 'strike'),
    entry('k1', 'p2', 'ko'),
    entry('f', 'p2', 'first_input'),
    entry('g', 'p2', 'clear'),
    entry('h', 'p2', 'share', 0, { method: 'cancelled' }),
    entry('i', 'p1', 'share', 0, { method: 'copied' }),
    entry('j', 'p3', 'ready'),
    entry('k', 'p1', 'first_input', 1000),
    entry('l', 'p2', 'first_input', 7 * 86400000),
    entry('m', 'p1', 'first_input', 7 * 86400000),
  ]
  const result = await aggregate(records.reverse())
  assert.equal(result.duplicates, 1)
  assert.deepEqual(result.report[0], {
    date: '2026-12-12',
    opens: 2,
    players_started: 2,
    dau: 2,
    repeat_players: 1,
    players_cleared: 1,
    share_actions_uv: 1,
    invited_starts_uv: 1,
    new_active: 2,
    repeat_rate: 0.5,
    d1: 0.5,
    d7: 1,
  })
  assert.equal(result.report[1].new_active, 0)
  assert.equal(result.report[1].d1, null)
  const incomplete = await aggregate(records, { through: '2026-12-13' })
  assert.equal(incomplete.report[0].d7, null)
  assert.equal(incomplete.report.length, 2)
  assert.equal(JSON.stringify(result).includes('p1'), false)
})

test('refuses malformed exports and dates, including invalid player tokens', async () => {
  await assert.rejects(aggregate(['{bad}']), /line 1/)
  await assert.rejects(aggregate([entry('test', 'address@example.org', 'first_input')]), /line 1/)
  await assert.rejects(aggregate([], { through: '2026-09-31' }), /YYYY-MM-DD/)
  assert.deepEqual((await aggregate([])).report, [])
})

test('level analysis counts only controlled play and the next played course within one minute', async () => {
  const log = []
  function race(player, stage, second, ending, extra = {}) {
    const fields = { stage, mode: 'level', ...extra }
    function push(name, ms) {
      log.push(entry('evt' + log.length, player, name, second * 1000 + ms, fields))
    }
    push('start', 0)
    if (ending === 'idle') return
    push('first_input', 250)
    if (ending) push(ending, 5000)
  }
  race('A', 6, 0, 'fail', { progress: 100, bossLeft: 1, hits: 2, lastHit: 'bar' })
  log.push(log.at(-1))
  race('A', 6, 10, 'clear', { stars: 3, diamonds: 7 })
  race('A', 7, 30, 'quit')
  race('B', 6, 10, 'fail', { lastHit: 'bar' })
  race('B', 6, 75, 'clear', { stars: 2, diamonds: 2 }) // 60.25 seconds after failure
  race('C', 6, 20, 'clear', { guest: true, stars: 3 })
  race('D', 6, 20, 'idle')
  race('F', 6, 75, null)
  race('E', 6, 190, 'fail', { lastHit: 'bar' }) // end of observation
  race('G', 24, 10, 'clear', { stars: 3 })
  const { report, duplicates } = await stageReport(log.reverse())
  assert.equal(duplicates, 1)
  assert.deepEqual(
    report.map((r) => r.stage),
    [6, 7, 24],
  )
  const [s, n, last] = report
  assert.equal(s.trial_starts, 1)
  assert.equal(s.starts, 7)
  assert.equal(s.played, 6)
  assert.equal(s.clears, 2)
  assert.equal(s.failures, 3)
  assert.equal(s.missing_result, 1)
  assert.equal(s.all_gems, 1)
  assert.equal(s.top_failure, 'bar')
  assert.equal(s.top_count, 2)
  assert.equal(s.clear_rate, 0.3333)
  assert.equal(s.three_star_rate, 0.1667)
  assert.equal(s.eligible_fails, 2)
  assert.equal(s.retry_60s, 0.5)
  assert.equal(s.next_60s, 0.5)
  assert.equal(n.quits, 1)
  assert.equal(last.next_60s, null)
  assert.equal(last.eligible_clears, 0)
  assert.deepEqual((await stageReport([])).report, [])
  await assert.rejects(
    stageReport([entry('bad', 'D', 'start', 0, { stage: 25, mode: 'level' })]),
    /Invalid level/,
  )
})

test('daily, alternative stages and passive starts interrupt a streak of retries', async () => {
  const lines = []
  let time = 0
  const add = (stage, name, mode = 'level') => {
    lines.push(
      entry('id' + lines.length, 'single_player', name, time, {
        stage,
        mode,
        hits: 1,
        progress: 100,
        bossLeft: 1,
      }),
    )
    time += 1000
  }
  for (const other of ['level', 'daily', 'endless']) {
    add(24, 'start')
    add(24, 'first_input')
    add(24, 'fail')
    add(1, 'start', other)
  }
  add(24, 'start')
  add(24, 'first_input')
  add(24, 'clear')
  lines.push(entry('ending', 'single_player', 'ready', 120000))
  const { report } = await stageReport(lines)
  const last = report.at(-1)
  assert.equal(last.top_failure, 'boss')
  assert.equal(last.top_count, 3)
  assert.equal(last.eligible_fails, 3)
  assert.equal(last.retry_60s, 0)
  assert.equal(JSON.stringify(report).includes('single_player'), false)
})

test(
  'streaming a synthetic million-player export counts each visitor once',
  { skip: process.env.VOLUME !== '1' },
  async () => {
    function* fixture() {
      for (let i = 0; i < 1000000; i++) {
        yield entry('e' + i, 'p' + i, 'first_input')
        if (i % 20 === 0) yield entry('r' + i, 'p' + i, 'first_input')
        if (i % 10 === 0) yield entry('e' + i, 'p' + i, 'first_input')
        if (i % 5 === 0) yield entry('b' + i, 'p' + i, 'first_input', 86400000)
      }
    }
    const { read, duplicates, report } = await aggregate(fixture())
    assert.equal(read, 1350000)
    assert.equal(duplicates, 100000)
    assert.equal(report[0].new_active, 1000000)
    assert.equal(report[0].dau, 1000000)
    assert.equal(report[0].repeat_rate, 0.05)
    assert.equal(report[0].d1, 0.2)
    assert.equal(report[1].dau, 200000)
    assert.equal(report[1].new_active, 0)
    assert.equal(report[1].d1, null)
  },
)
