import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hydrate, lastOpen, settle } from '../src/game/profile'
import { challenge, publicBase, rivalScore, shareCopy } from '../src/share'
import { playRoute } from './pilot'
import { Run } from '../src/game/run'
import { firstJumpWindow } from '../src/game/coach'

test('level and UTC+8 daily invitations preserve scores and route only', () => {
  for (const run of [
    playRoute({ mode: 'level', level: 24 }).run,
    playRoute({ mode: 'daily', day: '20261201' }).run,
  ]) {
    const { url } = shareCopy(
      run,
      new URL('https://test-user:fake@play.example.org/duck/?session=secret#page=3'),
    )
    assert.ok(url.startsWith('https://play.example.org/duck/#'))
    assert.doesNotMatch(url, /page|session|secret|test-user|fake/)
    const decoded = challenge(new URL(url).hash, '20261201')
    assert.deepEqual(decoded?.race, run.course.race)
    assert.equal(rivalScore(decoded, run.course.race), run.score)
    assert.equal(rivalScore(decoded, { mode: 'level', level: 2 }), 0)
    assert.equal(rivalScore(decoded, { mode: 'daily', day: '20261202' }), 0)
  }
  assert.equal(challenge('#daily=20261201&beat=41', '20261202')?.expired, true)
  for (const value of [
    '#level=0&beat=1',
    '#level=35&beat=2',
    '#daily=alert(1)',
    '#level=2&beat=x',
    '#level=4&beat=99999999',
    '#level=1&beat=-1',
  ]) {
    assert.equal(challenge(value), null)
  }
})

test('a public score card never exposes a local, preview or private network address', () => {
  for (const s of [
    'file:///Users/player/duck.html',
    'http://127.0.0.1:3000/',
    'https://localhost/duck',
    'https://a.preview.chatgpt.site/?secret=0',
    'http://192.168.18.66/',
    'http://10.20.30.40',
    'http://[::1]/',
    'http://172.25.7.1:8181/duck/',
    'http://mybox.local/',
  ]) {
    assert.equal(publicBase(new URL(s)), '')
  }
})

test('invited trials grant collected coins without bypassing campaign locks', () => {
  const p = hydrate()
  const finished = playRoute({ mode: 'level', level: 24 }).run
  const guest = Object.assign(new Run(finished.course.race, true), finished, { guest: true })
  const progress = JSON.stringify(p.levels)
  const { earned } = settle(p, guest)
  assert.equal(earned, finished.coins)
  assert.equal(lastOpen(p.levels), 1)
  assert.equal(p.current, 1)
  assert.equal(JSON.stringify(p.levels), progress)
})

test('the first jump prompt stays hidden if the approaching coin will trigger invincibility', () => {
  const r = new Run({ mode: 'level', level: 1 })
  const bar = r.course.items.find((it) => it.kind === 'bar')!
  r.course.items = [{ ...bar, kind: 'coin', d: bar.d - 0.48 * r.course.speed, y: 0.86 }, bar]
  r.distance = bar.d - 0.8 * r.course.speed
  r.speed = r.course.speed
  r.charge = 17
  while (!r.inBurst && r.age < 1) {
    assert.equal(firstJumpWindow(r), false)
    r.advance(1 / 60)
  }
  assert.ok(r.inBurst)
})
