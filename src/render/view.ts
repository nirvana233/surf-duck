import { clamp, type Item } from '../game/course'
import type { Run } from '../game/run'

/** Same chase camera and track spline for WebGL and the low-power renderer. */
export class View {
  w = 0
  h = 0
  aspect = 1
  f = 1
  horizon = 0.246
  pitch = 0
  sy = 0
  cy = 1
  x = 0
  y = 4
  z = 6
  amount = 0
  ph = 0
  center = 0
  slope = 0
  distance = 0
  energy = 0
  giant = 0
  tilt = 0
  trauma = 0
  reduced = false
  private rearEdge = 0

  resize(w: number, h: number) {
    this.w = w
    this.h = h
    this.aspect = w / h
  }
  update(run: Run, dt: number) {
    const { distance: d, course: c } = run
    this.distance = d
    this.amount = c.bend
    this.ph = (c.seed % 962) * 0.085
    this.center = this.curve(0)
    this.slope = (this.curve(2) - this.center) * 0.5
    this.energy += ((run.inBurst ? 1 : run.rushing ? 0.72 : 0) - this.energy) * (1 - Math.exp(-8 * dt))
    this.giant += (Number(run.giant) - this.giant) * (1 - Math.exp(-13 * dt))
    this.trauma = Math.max(0, this.trauma - dt * 4.4)
    const sway = this.reduced ? 0 : this.trauma ** 2
    const boost = this.reduced ? 0 : this.energy
    const landscape = clamp((this.aspect - 0.53) * 1.55, 0, 1)
    const jump = run.height
    this.f = 0.69 + 0.24 * landscape - boost * 0.062
    this.horizon = 0.247 - 0.025 * landscape
    this.pitch = Math.atan((0.5 - this.horizon) / this.f)
    this.sy = Math.sin(this.pitch)
    this.cy = Math.cos(this.pitch)
    const alpha = Math.atan((0.277 + 0.022 * landscape) / this.f)
    const scale = Math.min(0.105 + 0.01 * landscape, 0.124 * this.aspect)
    const dist = ((this.f + 0.052 * boost) / scale / Math.cos(alpha)) * (1 + this.giant * 0.11)
    this.y = Math.sin(alpha + this.pitch) * dist + jump * 0.164 + sway * 0.084 * Math.sin(run.age * 70)
    this.z = Math.cos(alpha + this.pitch) * dist
    this.x = run.x * (0.72 - 0.32 * landscape) + sway * 0.14 * Math.sin(run.age * 46)
    this.tilt = this.reduced ? 0 : clamp(-run.steer * 0.023 - this.slope * 0.04, -0.042, 0.042)
    // Intersect the bottom of the tilted viewport with the water. Tall phones
    // see further behind the board, especially when jumping out of a turn.
    const bottom = 0.52 + Math.abs(this.tilt) * this.aspect * 0.5
    this.rearEdge =
      (this.y * (this.f * this.cy - bottom * this.sy)) / (bottom * this.cy + this.f * this.sy) - this.z
  }
  visible(item: Item, ahead: number) {
    if (item.used) return false
    // The far tip of a sweeper or the top of a hoop can still be on screen
    // after its centre has crossed the bottom edge. Keep the entire silhouette.
    const margin = item.kind === 'spinner' || item.kind === 'ring' ? 5.5 : 3.9
    return ahead >= this.rearEdge - margin
  }
  private curve(delta: number) {
    const s = delta + this.distance
    return (
      this.amount * (Math.sin(0.053 * s + this.ph) * 3.85 + Math.sin(0.086 * s + this.ph * 0.55) * 1.72)
    )
  }
  road(delta: number) {
    return this.curve(delta) - this.center - this.slope * delta * (0.94 / (1 + Math.abs(delta) * 0.012))
  }
  /** Project (x, y, ahead) to CSS pixels, plus scale in px/m. */
  point(x: number, y: number, ahead: number) {
    const z = this.z + ahead,
      dy = this.y - y
    const s = (this.h * this.f) / Math.max(0.01, z * this.cy + dy * this.sy)
    return {
      x: this.w * 0.5 + (x - this.x + this.road(ahead)) * s,
      y: this.h * 0.5 + (dy * this.cy - z * this.sy) * s,
      s,
    }
  }
}
export interface Renderer {
  readonly element: HTMLCanvasElement
  readonly view: View
  reset(run: Run, skin: number, reduced: boolean): void
  resize(w: number, h: number): void
  draw(run: Run, dt: number): void
  dispose(): void
}
