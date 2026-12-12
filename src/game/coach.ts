import { ENERGY, type Run } from './run'
import { TWIN_OFFSET } from './flight'

// Time the cue against the approaching pole. A previous collision, boost,
// different display rate or a break in play can shift its time of arrival.
export function firstJumpWindow(run: Run) {
  if (run.course.race.mode !== 'level' || run.course.race.level !== 1 || run.flying || run.inBurst)
    return false
  const bar = run.course.items.find((o) => o.kind === 'bar')
  if (!bar || bar.used || bar.passed || Math.abs(bar.x - run.x) > 1.6) return false
  const seconds = (bar.d - run.distance) / run.course.speed
  if (seconds > 0.835 || seconds <= 0.16) return false
  if (
    run.charge === ENERGY - 1 &&
    run.course.items.some(
      (o) =>
        o.kind === 'coin' &&
        !o.used &&
        o.d > run.distance &&
        o.d < bar.d &&
        o.y < 1.55 &&
        Math.abs(o.x - run.x) < 0.85 &&
        Math.abs(o.x - run.targetX) < 0.85,
    )
  )
    return false
  return true
}

export function instruction(run: Run, first: boolean, keyboard: boolean, urgent: boolean) {
  if (run.outcome !== 'racing') return ''
  const { race, speed } = run.course
  if (urgent) return keyboard ? '现在按空格，跳！' : '现在轻点或松手，跳！'
  if (first && race.mode === 'level' && race.level === 1) {
    const at = run.distance / speed
    if (at >= 2.56 && at <= 4.35 && run.x > -0.95)
      return keyboard ? '按左键，跟着星币走' : '向左滑，跟着星币走'
    if (at >= 5.15 && at <= 6.61 && run.x < -1.45)
      return keyboard ? '按右键，回到中间' : '向右滑，回到中间'
    if (run.inBurst && at < 11.8) return '能量满了，冲刺时无敌！'
  }
  const { stage } = run.course
  if (stage && race.mode === 'level') {
    if (race.level === 1) {
      if (run.nominal < 9) {
        if (run.age < (first ? 3.68 : 2.24))
          return keyboard ? '左右键移动，空格跳跃' : '左右滑动，松手跳跃'
        return ''
      }
      for (let i = run.firstVisible; i < run.course.items.length; i++) {
        const item = run.course.items[i]
        const lead = (item.d - run.distance) / speed
        if (lead > 0.79) break
        if (
          item.kind === 'bar' &&
          lead > 0.15 &&
          Math.abs(item.x - run.targetX) < 1.52 &&
          !run.inBurst &&
          !run.flying
        )
          return keyboard ? '横杆来了，按空格！' : '横杆来了，松手跳！'
      }
      return ''
    }
    if (run.giant) return '巨鸭无敌，冲进河豚群！'
    const rescue = run.rescueAt - run.nominal
    if (rescue < 0.75 && rescue > 0.23 && !run.flying)
      return keyboard ? '漏踩蓝板，按空格！' : '漏踩蓝板，松手跳！'
    if (stage.health && !run.bossHealth) {
      if (
        !run.goalMet &&
        run.course.items.some((it) => it.kind === 'ring' && !it.used && it.d > run.distance)
      )
        return '多穿一环，再拿一星！'
      if (run.age - run.lastStrike < 2.4)
        return run.course.world === 3 ? '海王退场，冲向宝箱！' : '首领退场，冲向宝箱！'
    }
    for (let i = run.firstVisible; i < run.course.items.length; i++) {
      const item = run.course.items[i]
      const time = (item.d - run.distance) / Math.max(speed, run.speed)
      if (time > 1.6) break
      if (item.used) continue
      if (item.kind === 'ramp' && item.turn && time < 1.14 && time > -0.43) {
        if (item.passed) return item.turn === 1 ? '空中向右，穿环！' : '空中向左，穿环！'
        if (time > 0) return item.turn === 1 ? '踩板后向右转！' : '踩板后向左转！'
      }
      if (item.passed || time < 0.12) continue
      if (item.kind === 'breaker' && item.crest) {
        const centre = (item.d - run.distance) / speed + TWIN_OFFSET
        // Show it on approach to landing, early enough to use the jump buffer.
        // One cue covers both crests. A second tap would spoil the exit.
        const canJump = !run.flying || (run.trick && run.jumpProgress > 0.8)
        if (
          item.crest === 'first' &&
          canJump &&
          centre < 0.775 + 0.23 * Math.max(0, run.speed / speed - 1)
        )
          return keyboard ? '双浪来了，按一次空格！' : '双浪来了，只跳一次！'
        continue
      }
      if (
        item.kind === 'breaker' &&
        (!run.flying || (run.trick && run.jumpProgress > 0.83)) &&
        (!run.inBurst || run.boost + 0.33 < time) &&
        (item.d - run.distance) / speed < 0.78 + 0.52 * Math.max(0, run.speed / speed - 1)
      )
        return keyboard ? '白浪来了，按空格！' : '白浪来了，松手跳！'
      if (item.kind === 'ramp' && run.bossHealth && time < 1.58)
        return run.bossHealth === 1 ? '再穿一环就赢！' : '踩跳台，穿环反击！'
      if (item.kind === 'booster' && time < 1.42) return '冲上蓝色箭头！'
      if (item.kind === 'tentacle' && !run.inBurst && time < 1.36 && Math.abs(run.x - item.x) < 1.53)
        return '红圈危险，快闪开！'
    }
    if (run.age < 1.65 || (run.age < 2.67 && !stage.health)) return stage.tip
    return ''
  }
  if (run.age < (first ? 3.68 : 2.24)) {
    return keyboard ? '左右键移动，空格跳跃' : '左右滑动，松手跳跃'
  }
  return ''
}
