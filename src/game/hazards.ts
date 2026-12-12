import { clamp, type Item, type ItemKind } from './course'
import type { Run } from './run'

export const rodHalf = 2.9
export function rodAngle(it: Item, distance: number, speed: number) {
  return it.phase + (it.swing * (distance - it.d)) / speed
}
export function tentacleRise(ahead: number, speed: number) {
  const u = clamp((1.15 - ahead / speed) * 2.4, 0, 1)
  return u * u * (3 - 2 * u)
}

// Swept rod in water coordinates. A bounding square would penalise a
// perfectly legal pass at the near end when the other end is rotating away.
function touchesRod(it: Item, ahead: number, deltaX: number, speed: number) {
  const angle = rodAngle(it, it.d - ahead, speed)
  const dx = Math.cos(angle),
    dz = Math.sin(angle)
  const a = clamp(deltaX * dx - ahead * dz, -rodHalf, rodHalf)
  const missX = deltaX - a * dx,
    missZ = ahead + a * dz
  return missX * missX + missZ * missZ < 0.78 * 0.78
}

// Minimum board clearance in metres, -1 means no contact.
export function obstacle(it: Item, ahead: number, deltaX: number, speed: number, giant: boolean) {
  const dx = Math.abs(deltaX) - (giant ? 0.8 : 0)
  switch (it.kind) {
    case 'spinner':
      return touchesRod(it, ahead, deltaX, speed) ? 0.81 : -1
    case 'breaker':
      return Math.abs(ahead) < 0.67 ? 0.8 : -1
    case 'vortex':
      return Math.abs(ahead) < 1.21 && dx < 1.36 ? 0.58 : -1
    case 'tentacle':
    case 'bumper':
      return ahead < 0.82 && ahead > -0.47 && dx < 1.53 ? 3.35 : -1
    case 'bar':
      return ahead < 0.58 && ahead > -0.38 && dx < 1.52 ? 0.58 : -1
    case 'puffer':
      return ahead < 0.74 && ahead > -0.38 && dx < 1.02 ? 0.94 : -1
    default:
      return -1
  }
}
export function rescueTip(kind?: ItemKind, mistake?: Run['lastMistake']) {
  if (mistake === 'early') return '跳早了，等靠近一点再跳'
  if (mistake === 'late') return '跳晚了，下次提前一点'
  if (mistake === 'pad') return '漏踩蓝板，跳过第二群河豚'
  if (mistake === 'double') return '两道浪紧挨着，一次跳过'
  switch (kind) {
    case 'tentacle':
      return '提前离开红圈，触手不能跳过'
    case 'bumper':
      return '红色浮标太高，左右滑开'
    case 'spinner':
      return '转杆靠近时，跳过中轴'
    case 'breaker':
      return '白浪到脚下前起跳'
    case 'vortex':
      return '紫色旋涡会吸人，提前起跳'
    default:
      return '跳过红杆，躲开河豚'
  }
}
