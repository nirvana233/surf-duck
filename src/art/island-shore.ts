import type { Vector3 } from 'three'
import { IslandMesh, mix, radial, shade, tau, vec } from './island-mesh'

/** Approximate contact shadows on sand with a few occlusion samples per prop. */
export class Shore extends IslandMesh {
  private contacts: { x: number; z: number; range: number; weight: number }[] = []

  contact(x: number, z: number, radius: number, weight = 0.55) {
    this.contacts.push({
      x: x + radius * 0.2,
      z: z - radius * 0.14,
      range: 1 / (radius * radius),
      weight,
    })
  }

  sand(r: number, depth = 0.9) {
    const coast = (u: number, v: number) => {
      const t = u * tau
      const irregularity = 1 + 0.055 * Math.sin(t * 3) + 0.03 * Math.sin(t * 5.0 + 1.6)
      const p = radial(t, r * irregularity * (1 - v * v))
      p.y = -0.39 + 1.02 * Math.sin(v * Math.PI * 0.5) ** 0.68
      p.z *= depth
      return p
    }
    this.patch(
      36,
      11,
      coast,
      (u, v) => {
        const p = coast(u, v)
        const c = mix(0xf18d45, 0xffdf92, Math.min(1, v * 2.4))
        let contact = 0
        for (const o of this.contacts) {
          const d = ((p.x - o.x) ** 2 + (p.z - o.z) ** 2) * o.range
          contact += o.weight * Math.max(0, 1 - d * 0.46) ** 2
        }
        return c.multiplyScalar(1 - Math.min(0.68, contact * 1.36))
      },
      true,
    )
  }

  rocks(x: number, z: number, size: number) {
    this.contact(x, z, size * 1.15)
    for (let i = 0; i < 3; i++) {
      const s = [0.85, 0.55, 0.34][i] * size
      const p = vec(x + [0, 0.8, -0.37][i] * size, 0.14, z + [0, -0.22, 0.62][i] * size)
      this.oval(
        p,
        s,
        s * 0.83,
        s * 0.91,
        (_u, v) => mix([0xa26549, 0x8f634c, 0xc97b53][i], [0xe3b180, 0xe5c298, 0xffdfad][i], v),
        8,
        4,
      )
    }
  }

  /** A fan of folded blades; darker undersides give each frond a glossy central ridge. */
  private blade(
    base: Vector3,
    angle: number,
    length: number,
    width: number,
    arc: number,
    lift: number,
    color: number,
    cuts: boolean,
  ) {
    const along = radial(angle),
      across = radial(angle + Math.PI / 2)
    const stations = cuts
      ? [0, 0.11, 0.21, 0.31, 0.42, 0.54, 0.56, 0.59, 0.67, 0.75, 0.77, 0.79, 0.87, 0.94, 1]
      : [0, 0.38, 0.72, 1]
    this.patch(
      stations.length - 1,
      2,
      (_u, v, i, j) => {
        const t = stations[i]
        const spread = Math.sin(Math.PI * t) ** 0.54
        const nick = cuts && ((i === 6 && j === 0) || (i === 10 && j === 2)) ? 0.26 : 1
        const p = base
          .clone()
          .addScaledVector(along, t * length)
          .addScaledVector(across, spread * width * (v * 2 - 1) * nick + t * t * 0.14)
        p.y += lift * t + arc * 4 * t * (1 - t) - spread * width * (j === 1 ? 0 : 0.4 * nick)
        return p
      },
      (u, v) => mix(0x08793c, color, Math.min(1, u * 1.8)).multiplyScalar(v === 0.5 ? 1.24 : 0.58),
    )
  }

  bush(x: number, z: number, size: number, flowers = false) {
    this.contact(x, z, size * 1.32)
    const base = vec(x, 0.36, z)
    for (let i = 0; i < 3; i++) {
      const p = base.clone().add(radial(i * 2.45 + x, (i === 0 ? 0.26 : 0.58) * size))
      const s = [0.72, 0.58, 0.48][i] * size
      this.oval(
        p,
        s,
        s * 1.12,
        s,
        (_u, v) => mix(0x03623e, [0x7bcb16, 0x33bf2b, 0xb4dd23][i], v ** 2.8),
        8,
        4,
      )
    }
    const crown = vec(x, 0.34 + 0.76 * size, z)
    for (let i = 0; i < 6; i++) {
      this.blade(
        crown,
        x + i * 2.42,
        0.98 * size,
        0.33 * size,
        0.3 * size,
        (i % 2 ? -0.39 : -0.14) * size,
        [0x99dc17, 0x11bb49, 0x57d526][i % 3],
        false,
      )
    }
    if (flowers) {
      const flower = vec(x + size * 0.16, 0.44 + size * 0.95, z + size * 0.43)
      // One five-petal rosette inclined toward the water.
      this.patch(
        20,
        3,
        (u, v) => {
          const t = u * tau
          const w = v * (0.218 - 0.07 * Math.cos(t * 5))
          return vec(
            w * Math.sin(t),
            w * Math.cos(t) * 0.85 + 0.13 * v * v,
            -w * Math.cos(t) * 0.6 + 0.08 * v * v,
          )
            .multiplyScalar(size)
            .add(flower)
        },
        (_u, v) => mix(0xff941f, 0xff1838, v),
        true,
      )
      this.oval(flower, 0.082 * size, 0.083 * size, 0.081 * size, 0xffde0e, 6, 3)
    }
  }

  palm(x: number, z: number, dx: number, dz: number, height: number, spin = 0) {
    this.contact(x, z, 0.82)
    const scale = (height / 4) ** 0.72
    const trunk = (t: number) => vec(x + dx * t * (1.52 - 0.52 * t), 0.15 + height * t, z + dz * t)
    const bands = 7
    this.patch(
      8,
      bands * 3,
      (u, v, _i, j) => {
        const t = v + [0, 0.033, 0.043][j % 3]
        const r = scale * (0.253 - 0.112 * t) * (j % 3 === 2 ? 0.89 : 1)
        return trunk(t).add(radial(u * tau, r))
      },
      (_u, v) => {
        const t = Math.round(v * bands * 3) % 3
        return shade([0xc27c3b, 0xf1ac58, 0xa76337][t], 1 - Math.max(0, (v - 0.75) * 1.65))
      },
      true,
    )

    const crown = trunk(1)
    const palette = [0x8bdb12, 0x65ce12, 0xbedf15, 0x89d810, 0x4cc916]
    for (let i = 0; i < 10; i++) {
      const length = scale * (1.56 + Math.sin(i * 3.8) * 0.24 + (i < 6 ? 0.27 : 0))
      const t = i < 6 ? i / 6 : (i - 5.55) / 4
      const lift = (i < 6 ? -0.67 : 0.27) + Math.sin(i * 4.7) * 0.28
      this.blade(
        crown,
        spin + t * tau,
        length,
        scale * 0.49,
        scale * 0.63,
        scale * lift,
        palette[i % 5],
        true,
      )
    }
    for (let i = 0; i < 3; i++) {
      const p = radial(spin + (i - 1) * 1.36, scale * 0.26).add(crown)
      p.y -= (i === 1 ? 0.39 : 0.24) * scale
      const s = 0.23 * scale
      this.oval(p, s, s * 1.12, s, 0xd47a26, 7, 4)
    }
  }
}
