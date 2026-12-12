import { CatmullRomCurve3 } from 'three'
import { mix, radial, shade, tau, vec } from './island-mesh'
import type { Shore } from './island-shore'

const yellow = 0xffba09,
  coral = 0xff5323,
  cream = 0xfff8ea

/** One continuous channel that coils around the tower, then runs into the bay. */
export function slide(mesh: Shore) {
  const tower = (y: number) => vec(0, y, -0.66)
  mesh.palm(-2.32, 0.17, -1.05, 0.62, 3.39, 0.28)
  mesh.palm(1.72, -1.13, 1.41, 0.24, 3.24, 0.72)
  mesh.rocks(-3.16, 0.71, 0.93)
  mesh.rocks(2.62, -0.39, 0.91)
  mesh.bush(-1.8, 0.78, 0.89, true)
  mesh.bush(-0.5, -1.43, 1.03)
  mesh.bush(1.86, -0.23, 0.87, true)
  mesh.bush(-0.55, 1.48, 0.84)
  mesh.rocks(0.42, 2.45, 0.78)
  mesh.contact(0.23, -0.58, 1.85, 0.52)

  mesh.disk(tower(4.39), 1.23, 0.22, cream)
  for (const angle of [-0.33, 1.79, 3.15, 4.61]) {
    const pos = radial(angle, 0.936)
    const base = tower(0.24).add(pos)
    mesh.contact(base.x, base.z, 0.48)
    mesh.rod(base, tower(6.05).add(pos), 0.103, cream, 8)
  }
  // Keep the right side of the platform open at the start of the flume.
  for (let i = 4; i <= 12; i++) {
    const pos = radial((i * tau) / 12, 1.12)
    mesh.rod(tower(4.48).add(pos), tower(5.08).add(pos), 0.039, yellow, 5)
  }
  mesh.patch(
    16,
    4,
    (u, v) => {
      const p = radial(1.94 + u * (tau - 1.94), 1.12 + Math.cos(v * tau) * 0.046)
      return p.add(tower(5.08 + Math.sin(v * tau) * 0.046))
    },
    yellow,
  )

  // Number of sections is chosen so each color has its own boundary ring.
  const path = new CatmullRomCurve3([
    vec(0.09, 5.17, 0.09),
    vec(1.43, 5.0, -0.05),
    vec(1.92, 4.47, -1.3),
    vec(0.88, 4.02, -2.33),
    vec(-0.82, 3.67, -2.41),
    vec(-1.98, 3.24, -1.31),
    vec(-1.84, 2.94, 0.3),
    vec(-0.57, 2.63, 1.2),
    vec(1.29, 2.32, 1.29),
    vec(2.35, 1.97, 1.94),
    vec(2.52, 1.57, 2.78),
    vec(1.88, 1.12, 3.46),
    vec(0.78, 0.74, 3.69),
    vec(0.08, 0.42, 4.15),
    vec(-0.18, 0.17, 4.75),
  ])
  const spans = 12,
    steps = 5,
    count = steps * spans
  const centers = path.getSpacedPoints(count)
  const across = centers.map((_, i) => {
    const a = centers[Math.max(0, i - 1)],
      b = centers[Math.min(count, i + 1)]
    return vec(b.z - a.z, 0, a.x - b.x).normalize()
  })
  const local = (i: number, x: number, y: number) => {
    const p = centers[i].clone().addScaledVector(across[i], x)
    p.y += y
    return p
  }

  for (let i = 0; i < spans; i++) {
    const c = i % 2 ? yellow : coral
    mesh.patch(
      10,
      steps,
      (u, _v, _j, k) => {
        const a = Math.PI * (u - 0.5)
        return local(i * steps + k, 0.593 * Math.sin(a), -0.593 * Math.cos(a))
      },
      (u) => shade(c, 0.78 + Math.abs(2 * u - 1) * 0.26),
    )
  }
  for (const sign of [-1, 1]) {
    mesh.patch(
      5,
      count,
      (u, _v, _j, k) => local(k, sign * 0.59 + Math.sin(tau * u) * 0.057, Math.cos(tau * u) * 0.057),
      yellow,
      true,
    )
  }
  mesh.patch(
    2,
    count,
    (u, _v, _j, k) => local(k, (u - 0.5) * 0.876, -0.347 - Math.sin(u * Math.PI) * 0.032),
    (u) => mix(0x17c4ff, 0xcaf8ff, Math.abs(2 * u - 1) ** 2),
  )

  for (const t of [0.12, 0.29, 0.45, 0.62, 0.75, 0.84]) {
    const p = centers[Math.round(t * count)]
    const top = p.clone().setY(p.y - 0.52)
    mesh.contact(p.x, p.z, 0.52)
    mesh.rod(p.clone().setY(-0.19), top, 0.12, cream, 7)
    mesh.rod(top.clone().setY(p.y - 0.76), top, 0.13, cream, 7, 0.25)
  }
  for (let i = 0; i < 9; i++) {
    const r = 0.125 + 0.061 * Math.sin(i * 4.7)
    const p = local(count, (i - 4) * 0.16, -0.116 + 0.08 * Math.cos(i * 2.1))
    const foam = p.add(vec(0, 0, 0.12 * Math.sin(i * 0.84)))
    mesh.oval(foam, r * 1.4, r, r, 0xf3ffff, 6, 3)
  }
  mesh.sand(3.89)
}
