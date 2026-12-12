import type { Run } from '../game/run'

type Fish = { x: number; vx: number; age: number; spin: number }
export class Splash {
  private school: Fish[] = []
  reset() {
    this.school.length = 0
  }
  animate(
    run: Run,
    dt: number,
    reduced: boolean,
    draw: (x: number, y: number, d: number, angle: number) => void,
  ) {
    if (reduced) return
    for (const e of run.feedback) {
      if (e.kind !== 'flung') continue
      const dir = Math.abs(e.x) > 0.5 ? Math.sign(e.x) : run.smashes % 2 === 0 ? -1 : 1
      this.school.push({ x: e.x, vx: dir * 10.6, age: 0, spin: dir * 11.5 })
    }
    for (let i = this.school.length - 1; i >= 0; i--) {
      const f = this.school[i]
      f.age += dt
      const t = f.age
      if (t > 0.86) {
        this.school.splice(i, 1)
        continue
      }
      draw(f.x + t * f.vx, 0.69 + 10.8 * t - 14 * t * t, 0.76 + 5.26 * t, f.spin * t)
    }
  }
}
