import type { Group, Vector3 } from 'three'
import { IslandMesh, mix, radial, shade, tau, vec } from './island-mesh'
import { Shore } from './island-shore'
import { slide } from './island-slide'

export type SceneryKind = 'palms' | 'lighthouse' | 'slide' | 'beach' | 'sailboat' | 'balloon'

const cream = 0xfff8e8,
  red = 0xff3927,
  yellow = 0xffc005,
  blue = 0x00ace1

function balloon(mesh: IslandMesh) {
  const gores = 12
  for (let i = 0; i < gores; i++) {
    const base = [red, yellow, red, cream][i % 4]
    mesh.patch(
      5,
      14,
      (u, v) => {
        const t = v * Math.PI
        const r = 0.38 * (1 - v) ** 2 + 1.55 * Math.sin(t) * (0.67 + v * 0.68)
        const p = radial(((i + u) * tau) / gores, r * (1 + Math.sin(u * Math.PI) * 0.035))
        p.y = 1.18 + 3.96 * ((1 - Math.cos(t)) * 0.32 + v * (2 - v) * 0.36)
        return p
      },
      (u, v) => shade(base, (0.74 + 0.26 * Math.sin(u * Math.PI)) * Math.min(1, 0.65 + v * 1.12)),
    )
  }
  mesh.disk(vec(0, 1.1, 0), 0.41, 0.14, 0xff7500)
  mesh.disk(vec(0, 1.05, 0), 0.37, 0.065, yellow)
  mesh.rod(vec(0, 0.82, 0), vec(0, 1.1, 0), 0.085, 0xffca0b, 6, 0.17)
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    mesh.rod(radial(a, 0.39).setY(0.4), radial(a, 0.34).setY(1.15), 0.027, 0x924434)
  }
  mesh.lathe(
    vec(0, 0, 0),
    [
      [0, 0],
      [0.28, 0],
      [0.33, 0.05],
      [0.39, 0.48],
      [0, 0.48],
    ],
    (_u, v) => mix(0xba511f, 0xfba52f, v),
    10,
  )
  mesh.hoop(vec(0, 0.46, 0), 0.39, 0.062, 0xffcf3a, 10)
  mesh.hoop(vec(0, 0.09, 0), 0.33, 0.036, 0xde7014, 10)
}

function sailboat(mesh: IslandMesh) {
  const hull = (u: number, t: number) => {
    const a = u * tau
    const x = Math.sin(a)
    const p = vec(1.72 * x, 0, 0.59 * Math.cos(a) * (1 - x * 0.5))
    p.multiplyScalar(0.78 + 0.21 * t)
    p.y = -0.34 + t * (0.85 + 0.14 * x * x + 0.11 * x)
    return p
  }
  mesh.patch(22, 3, (u, v) => hull(u, v * 0.78), cream, true)
  mesh.patch(22, 1, (u, v) => hull(u, 0.78 + v * 0.18), red, true)
  mesh.patch(22, 2, (u, v) => hull(u, 0.96 + v * 0.09), cream, true)
  mesh.patch(22, 2, (u, v) => hull(u, 1.03).lerp(vec(0, 0.535, 0), v), 0xf7a23b, true)

  mesh.rod(vec(0.12, 0.4, 0), vec(0.12, 3.9, 0), 0.042, cream, 8, 0.031)
  mesh.oval(vec(0.12, 3.9, 0), 0.078, 0.078, 0.078, yellow, 7, 4)
  mesh.rod(vec(-1.53, 0.75, 0), vec(0.12, 0.75, 0), 0.046, 0xdc5c14)
  mesh.rod(vec(1.55, 0.88, 0.07), vec(1.43, 0.65, 0.04), 0.022, 0xd5701a)
  mesh.rod(vec(0.12, 3.32, 0), vec(0.23, 3.1, 0.06), 0.022, cream)
  for (const x of [-0.72, -0.21, 0.3]) {
    const a = Math.asin(x / 1.63)
    const depth = hull(a / tau, 0.64).z
    for (const sign of [-1, 1]) {
      mesh.oval(vec(x, 0.15, sign * depth), 0.086, 0.086, 0.042, 0x085281, 8, 4)
    }
  }
  // Both sails billow in the same direction, keeping their silhouettes distinct.
  const sail = (x: number, width: number, bottom: number, height: number, main: number) => {
    for (let i = 0; i < 5; i++) {
      mesh.patch(
        6,
        2,
        (u, v) => {
          const t = (v + i) / 5
          return vec(
            x + u * width * (1 - t ** 1.4),
            bottom + t * height + u * 0.047,
            (0.38 * Math.sin(Math.PI * u) + Math.sin(Math.PI * t) * 0.18) * (1 - t) + x * 0.28,
          )
        },
        (_u, v) => shade(i % 2 ? cream : main, 0.92 + v * 0.08),
      )
    }
  }
  sail(0.055, -1.58, 0.76, 2.84, blue)
  sail(0.23, 1.31, 0.84, 2.27, yellow)
  mesh.patch(
    5,
    1,
    (u, v) =>
      vec(0.12 - u * 0.86, 3.66 + 0.34 * (v - 0.5) * (1 - u) + u * 0.08, Math.sin(u * tau) * 0.07),
    red,
  )
}

function palms(mesh: Shore) {
  mesh.palm(-0.42, -0.55, -1.73, 0.28, 4.08, 0.4)
  mesh.palm(0.29, -0.63, 1.76, 0.66, 3.37, 0.6)
  mesh.palm(0.09, 0.64, 0.34, 0.81, 2.7, 0.84)
  mesh.bush(-1.63, -0.2, 1.06, true)
  mesh.bush(0, -1.68, 1.32)
  mesh.bush(1.59, -0.32, 1.14)
  mesh.bush(0.48, 1.04, 0.92, true)
  mesh.bush(-0.92, 1.12, 0.72)
  mesh.rocks(-2.7, 0.86, 1.04)
  mesh.rocks(2.21, 1.13, 1.07)
  mesh.rocks(-1.35, 2.23, 0.78)
  mesh.rocks(0.84, -2.54, 0.93)
  mesh.rocks(0.9, 2.15, 0.53)
  mesh.sand(3.66)
}

/** A striped domed canopy with rounded scallops and a little finial. */
function parasol(mesh: IslandMesh, at: Vector3, radius: number, main: number, alternate = cream) {
  for (let i = 0; i < 10; i++) {
    const c = i % 2 ? main : alternate
    mesh.patch(
      3,
      4,
      (u, v) => {
        const p = radial(((i + u) * tau) / 10, Math.sin(v * 1.51) * radius)
        p.y = radius * (0.48 * Math.cos(v * 1.51) - 0.16 * Math.sin(u * Math.PI) * v ** 5)
        return p.add(at)
      },
      (u, v) => shade(c, 1 - (1 - Math.sin(Math.PI * u)) * 0.07 - v ** 6 * 0.11),
    )
  }
  mesh.oval(at.clone().add(vec(0, 0.52 * radius, 0)), 0.068, 0.12, 0.068, yellow, 8, 4)
}

function chair(mesh: IslandMesh, x: number, z: number, angle: number, tint: number) {
  const axis = radial(angle),
    cross = radial(angle + Math.PI / 2)
  const local = (u: number, y: number, v: number) =>
    vec(x, 0.48 + y, z)
      .addScaledVector(cross, u)
      .addScaledVector(axis, v)
  for (const s of [-0.37, 0.37]) {
    mesh.rod(local(s, -0.16, 0.31), local(s, 1.03, -0.48), 0.04, 0xe49339)
    mesh.rod(local(s, -0.12, -0.39), local(s, 0.32, 0.58), 0.04, 0xe49339)
  }
  for (let i = 0; i < 5; i++) {
    mesh.patch(
      1,
      2,
      (u, _v, _i, j) => {
        const off = 0.74 * ((i + u) / 5 - 0.5)
        return local(off, [0.98, 0.18, 0.32][j], [-0.44, -0.07, 0.58][j])
      },
      i % 2 ? cream : tint,
    )
  }
}

function beach(mesh: Shore) {
  mesh.palm(-1.86, -0.38, -1.36, -0.19, 3.82, 0.15)
  mesh.palm(0.98, -1.41, 1.08, -0.41, 4.17, 0.6)
  mesh.bush(-2.06, 0.49, 0.96, true)
  mesh.bush(-1.19, -1.51, 1.24)
  mesh.bush(0.65, -1.58, 0.99)
  mesh.bush(2.1, -0.82, 0.8, true)
  mesh.rocks(2.98, -0.03, 0.81)
  mesh.rocks(-3.04, 0.95, 0.94)
  mesh.rocks(-0.35, -2.82, 0.8)
  for (const [x, z, s, c] of [
    [-0.89, 0.4, 1.24, red],
    [1.46, 0.21, 1.04, yellow],
  ]) {
    mesh.contact(x, z, s * 1.26, 0.44)
    const top = vec(x, 1.98 + (s - 1) * 1.44, z)
    mesh.rod(vec(x, 0.26, z), top.clone().add(vec(0, 0.49 * s, 0)), 0.051, 0xcd7630)
    parasol(mesh, top, s, c)
  }
  chair(mesh, -1.04, 1.29, 0.32, 0x04c7f1)
  chair(mesh, 0.97, 1.23, -0.24, 0x049cdf)
  mesh.contact(-1.04, 1.29, 0.78)
  mesh.contact(0.97, 1.23, 0.78)
  const ball = vec(1.94, 0.692, 1.88)
  const tiltAxis = vec(1, 0, 0)
  const colors = [blue, cream, red, cream, yellow, cream]
  mesh.contact(ball.x, ball.z, 0.62, 0.7)
  for (let i = 0; i < colors.length; i++) {
    mesh.patch(
      4,
      8,
      (u, v) => {
        const p = radial(((i + u) * tau) / 6, Math.sin(v * Math.PI) * 0.38)
        p.y = 0.38 * Math.cos(v * Math.PI)
        return p.applyAxisAngle(tiltAxis, 0.83).add(ball)
      },
      colors[i],
    )
  }
  mesh.sand(4.02)
}

function lighthouse(mesh: Shore) {
  mesh.palm(-1.76, -0.63, -1.12, 0.01, 3.39, 0.84)
  mesh.palm(1.75, -0.82, 0.86, 0.33, 2.57, 0.4)
  mesh.bush(-2.16, 0.16, 1.01, true)
  mesh.bush(-0.64, -1.72, 0.98)
  mesh.bush(1.45, -1.4, 0.96)
  mesh.bush(1.99, 0.28, 1.16, true)
  mesh.bush(-1.32, 1.03, 0.74)
  mesh.rocks(-3.08, 0.82, 0.95)
  mesh.rocks(2.28, 1.54, 1.11)
  mesh.rocks(0, -2.63, 1.12)
  mesh.rocks(-1.95, 2.13, 0.73)
  mesh.contact(0, -0.16, 1.6)
  mesh.contact(0, 0.89, 0.72, 0.44)
  mesh.sand(4.18)
  const at = (y: number) => vec(0, y, -0.16)
  mesh.disk(at(0.47), 1.21, 0.34, cream)
  mesh.disk(vec(0, 0.51, 1.08), 0.53, 0.18, 0xffedc0, 12)
  const r = (y: number) => 1.059 - 0.079 * y
  for (let i = 0; i < 5; i++) {
    const y = 0.81 + 0.744 * i
    mesh.rod(at(y), at(y + 0.744), r(y), i % 2 ? red : cream, 20, r(y + 0.744))
  }
  mesh.lathe(
    at(0),
    [
      [0.66, 4.49],
      [1.01, 4.69],
      [1.06, 4.73],
      [1.06, 4.88],
      [0, 4.88],
    ],
    cream,
    20,
  )
  for (let i = 0; i < 12; i++) {
    const p = radial((i * tau) / 12, 0.98)
    mesh.rod(at(4.86).add(p), at(5.34).add(p), 0.027, cream, 5)
    if (i % 2 === 0) {
      const q = radial((i * tau) / 12, 0.635)
      mesh.rod(at(4.82).add(q), at(5.99).add(q), 0.055, cream)
    }
  }
  mesh.hoop(at(5.34), 0.98, 0.043, cream)
  mesh.lathe(
    at(0),
    [
      [0.62, 4.86],
      [0.62, 5.11],
      [0.62, 5.54],
      [0.62, 5.92],
    ],
    (_u, v) => mix(0x06598f, 0x65d2f1, Math.sin(v * Math.PI)),
    18,
  )
  for (let i = 0; i < 6; i++) {
    mesh.patch(
      1,
      1,
      (u, v) => at(5.31 + 0.48 * v).add(radial((i * tau) / 6 + 0.19 + u * 0.165 + v * 0.245, 0.645)),
      (_u, v) => mix(0xc8f7fb, 0x54b9d6, v),
    )
  }
  mesh.lathe(
    at(5.92),
    [
      [0, 0],
      [0.81, 0],
      [0.89, 0.065],
      [0.87, 0.13],
      [0.68, 0.33],
      [0.51, 0.46],
      [0.21, 0.57],
      [0, 0.61],
    ],
    red,
    20,
  )
  mesh.hoop(at(5.93), 0.78, 0.067, 0xc92512, 20)
  mesh.rod(at(6.49), at(6.97), 0.054, yellow, 6, 0.011)
  mesh.oval(at(6.71), 0.16, 0.16, 0.16, red)

  // Arched door and windows follow the tower taper.
  function arch(angle: number, y: number, w: number, h: number) {
    for (const border of [true, false]) {
      mesh.patch(
        6,
        1,
        (u, v) => {
          const x = Math.sin((u - 0.5) * Math.PI) * (w + (border ? 0.053 : 0))
          const top = h + (border ? 0.051 : 0) + w * Math.sin(Math.PI * u)
          const level = y + v * top - (border && v === 0 ? 0.045 : 0)
          return at(level).add(radial(angle + x / r(level), r(level) + (border ? 0.018 : 0.035)))
        },
        border ? 0xffbf39 : 0x09578a,
      )
    }
  }
  arch(0, 0.81, 0.26, 0.71)
  for (let i = 0; i < 4; i++) {
    arch((i * Math.PI) / 2, 2.42, 0.14, 0.28)
    arch((i * Math.PI) / 2 + 0.63, 3.92, 0.14, 0.28)
  }
}

/** Place at the waterline, facing +Z. Clones share this group's GPU resources. */
export function makeScenery(kind: SceneryKind): Group {
  const mesh = new Shore()
  switch (kind) {
    case 'palms':
      palms(mesh)
      break
    case 'lighthouse':
      lighthouse(mesh)
      break
    case 'beach':
      beach(mesh)
      break
    case 'slide':
      slide(mesh)
      parasol(mesh, vec(0, 5.96, -0.66), 1.45, 0xff6927, yellow)
      break
    case 'sailboat':
      sailboat(mesh)
      break
    case 'balloon':
      balloon(mesh)
      break
  }
  return mesh.build(kind)
}
