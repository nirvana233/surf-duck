import { Run } from '../src/game/run'
import { type Race, itemX } from '../src/game/course'
import { LANE } from '../src/game/flight'
import { jumpBeat, rampBeat } from '../src/game/levels'

// Read the printed three-lane plan like a human, then send discrete lane
// changes and a jump about half a second before each jump obstacle.
export function plan(run: Run, delay = 0, jumpDelay = delay) {
  const beats = run.course.stage!.beats
  const t = run.nominal
  let lane = 0,
    jump = false
  let locked = 0
  for (const [at, row, turn] of beats) {
    const n = row.search(/[A-Z]/),
      key = row[n]
    const arrival = Math.max(locked, at - 0.9)
    if (t < arrival + delay) break
    lane = n - 1
    if (turn && t >= at + 0.05 + delay) lane += turn
    locked = at + (rampBeat(key) ? 0.92 : 0.12)
    const lead = key === 'Y' ? 0.51 : 0.45
    if (jumpBeat(key) && t >= at - lead + jumpDelay && t < at - 0.045) jump = true
  }
  return { lane, jump }
}

// A simple line follower. It only sees nearby coins and red obstacles.
// It uses the same aim() and jump() calls as touch/keyboard steering.
export function steer(run: Run) {
  if (run.course.stage) {
    const { lane, jump } = plan(run)
    run.aim(lane * LANE)
    if (jump && !run.flying) run.jump()
    return
  }
  const upcoming = run.course.items.slice(run.firstVisible)
  const coin = upcoming.find((o) => o.kind === 'coin' && o.d > run.distance + run.course.speed * 0.06)
  if (coin) run.aim(coin.x)
  const hazard = upcoming.find(
    (o) =>
      (o.kind === 'bar' || o.kind === 'puffer') &&
      o.d > run.distance &&
      o.d - run.distance < run.course.speed * 0.5 &&
      Math.abs(itemX(o, o.d) - run.targetX) < (o.kind === 'bar' ? 1.65 : 1.16),
  )
  if (hazard && !run.flying && run.boost < 0.56) run.jump()
}

export function playRoute(race: Race, reaction = 1 / 30) {
  const run = new Run(race)
  const issues: number[] = []
  while (run.outcome === 'racing' && run.age < 120) {
    steer(run)
    run.advance(reaction)
    if (run.feedback.some((f) => f.kind === 'crash')) issues.push(+run.distance.toFixed(1))
    run.feedback.length = 0
  }
  return { run, issues }
}
