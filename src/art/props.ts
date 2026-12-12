import type { Mesh, Vector3 } from 'three'
import { IslandMesh as Model, mix, shade, tau, vec } from './island-mesh'

const { sin, cos } = Math
const gold = 0xffb300,
  lemon = 0xffeb18,
  cream = 0xfff8e0
const red = 0xff2424,
  coral = 0xff5116,
  ink = 0x251330
const white = 0xffffff
const ocean = 0x0064d8

/** A raised enamel star, facing +Z. */
function star(m: Model, center: Vector3, r: number, back: number, front: number) {
  const outline = (i: number) => {
    const l = (i % 2 === 0 ? 1 : 0.54) * r
    return vec(sin(i * tau * 0.1) * l, cos(i * tau * 0.1) * l, 0)
  }
  for (let j = 0; j < 10; j++) {
    const a = outline(j),
      b = outline(j + 1)
    m.patch(
      1,
      1,
      (u, v) => {
        const p = a
          .clone()
          .lerp(b, u)
          .multiplyScalar(1.12 - 0.13 * v)
        p.z = r * 0.18 * v
        return p.add(center)
      },
      back,
    )
    m.patch(
      1,
      1,
      (u, v) => {
        const p = a
          .clone()
          .lerp(b, u)
          .multiplyScalar((1 - v) * 0.99)
        p.z = r * (0.18 + 0.078 * v)
        return p.add(center)
      },
      front,
    )
  }
}

function coin(m: Model) {
  const rim: [number, number][] = [
    [0, -0.069],
    [0.305, -0.069],
    [0.316, -0.09],
    [0.345, -0.094],
    [0.381, -0.065],
    [0.381, 0.065],
    [0.345, 0.094],
    [0.316, 0.09],
    [0.305, 0.069],
    [0, 0.069],
  ]
  const paint = [0xffb613, 0xff9212, gold, 0xffef4b, gold, 0xff9903, 0xfff061, lemon, 0xff8c03, 0xffb813]
  for (let j = 1; j < rim.length; ++j) {
    m.patch(
      24,
      1,
      (u, v) => {
        const [r, z] = rim[j - 1 + v]
        return vec(sin(tau * u) * r, cos(tau * u) * r, z)
      },
      (u, v) => shade(paint[j], 0.94 + 0.1 * cos(tau * u) + 0.12 * v),
      true,
    )
  }
  star(m, vec(0, 0, 0.071), 0.258, 0xff7800, 0xfff35f)
  star(m, vec(0, 0, -0.138), 0.251, 0xffbf00, lemon)
}

function fish(m: Model) {
  m.oval(
    vec(0, 0, 0),
    0.76,
    0.712,
    0.698,
    (_u, v) => mix(0xb80024, 0xff3019, Math.min(1, v * 1.6)),
    20,
    12,
  )
  m.oval(vec(0, -0.258, 0.165), 0.679, 0.494, 0.59, (_u, v) => mix(0xff5530, 0xffb043, v), 16, 9)
  for (let j = 0; j < 10; j++) {
    const a = (j * tau) / 10
    const axis = vec(sin(a), cos(a), -0.14)
    m.rod(
      axis.clone().multiplyScalar(0.64),
      axis.clone().multiplyScalar(0.972),
      0.142,
      0xa90b33,
      7,
      0.028,
    )
    m.oval(axis.clone().multiplyScalar(0.972), 0.029, 0.03, 0.03, 0xff5530, 6, 3)
  }
  for (let j = 0; j < 5; j++) {
    const a = (j * tau) / 5
    const axis = vec(sin(a) * 0.79, cos(a) * 0.79, 0.56)
    m.rod(axis.clone().multiplyScalar(0.67), axis.clone().multiplyScalar(0.93), 0.121, 0xff8517, 7, 0.012)
  }
  for (const s of [-1, 1]) {
    const x = s * 0.227
    m.oval(vec(x, 0.147, 0.6), 0.205, 0.232, 0.111, 0xfffded, 14, 10)
    m.oval(vec(x * 0.82, 0.156, 0.683), 0.099, 0.14, 0.05, ink, 12, 6)
    m.oval(vec(x * 0.82 - 0.025, 0.219, 0.726), 0.031, 0.034, 0.017, white, 7, 4)
    m.oval(vec(0.4 * s, -0.049, 0.61), 0.091, 0.05, 0.042, 0xff5d76, 8, 4)
    const a = vec(0.046 * s, 0.243, 0.691),
      b = vec(0.391 * s, 0.414, 0.487)
    m.rod(a, b, 0.061, ink, 8, 0.055)
    m.oval(a, 0.061, 0.061, 0.061, ink)
    m.oval(b, 0.055, 0.055, 0.055, ink)
    m.oval(vec(s * 0.693, -0.134, 0.02), 0.247, 0.114, 0.17, coral)
  }
  m.oval(vec(0, -0.098, 0.73), 0.119, 0.099, 0.057, 0x520e24, 12, 7)
  m.oval(vec(0, -0.126, 0.779), 0.067, 0.037, 0.01, 0xf33355, 12, 6)
}
function ramp(m: Model) {
  // Back edge is at the exact position where the jump starts.
  const path = (x: number, t: number, l = 0) => vec(x, 0.04 + 0.64 * t * t + l, 2.97 * (1 - t))
  m.patch(
    1,
    9,
    (u, v) => path(u * 2.38 - 1.19, v),
    (_, v) => mix(0x01b56c, 0x94f204, v),
  )
  m.patch(1, 1, (u, v) => vec(u * 2.4 - 1.2, -0.04 + v * 0.72, 0), 0x008886)
  for (const s of [-1, 1]) {
    m.patch(1, 9, (u, v) => path(1.19 * s, v, -u * (0.08 + 0.67 * v * v)), 0x008ab7)
    for (let i = 0; i < 6; i++)
      m.rod(path(s * 1.19, i / 6), path(s * 1.19, (i + 1) / 6), 0.1, i % 2 ? lemon : white, 8)
    for (let i = 0; i < 3; i++) {
      m.patch(
        3,
        3,
        (u, v) => path(s * 0.845 * u, 0.065 + i * 0.294 + 0.139 * (1 - u) + 0.117 * v, 0.024),
        0xf8ffdb,
      )
    }
  }
}
function ring(m: Model) {
  for (let j = 0; j < 16; j++) {
    m.patch(
      4,
      8,
      (u, v) => {
        const a = ((j + u) * tau) / 16,
          r = 1.39 + 0.113 * cos(v * tau)
        return vec(sin(a) * r, cos(a) * r, 0.113 * sin(v * tau))
      },
      j % 4 ? 0xffbb00 : 0xfff478,
    )
  }
  m.patch(
    48,
    5,
    (u, v) => {
      const r = 1.311 + 0.044 * cos(tau * v)
      return vec(sin(tau * u) * r, cos(tau * u) * r, 0.07 + sin(tau * v) * 0.048)
    },
    0xfffbc0,
    true,
  )
  star(m, vec(0, 1.39, 0.14), 0.38, 0xff7c00, lemon)
}
function bar(m: Model) {
  const edge = -1.34
  for (let i = 0; i < 9; i++) {
    const a = edge + (i * 2.68) / 9,
      b = edge + ((i + 1) * 2.68) / 9
    m.patch(
      14,
      1,
      (u, v) => {
        const x = v ? b : a,
          y = 0.327 * cos(u * tau)
        return vec(x + (Math.abs(x) > 1.31 ? 0 : 0.46 * y), y, 0.327 * sin(u * tau))
      },
      i % 2 ? cream : red,
      true,
    )
  }
  for (const s of [-1, 1]) {
    m.oval(vec(s * 1.34, 0, 0), 0.13, 0.331, 0.331, red, 10, 7)
    m.oval(vec(s * 1.17, -0.19, 0), 0.324, 0.303, 0.494, red, 10, 7)
  }
  m.oval(vec(0, 0.102, 0.221), 0.442, 0.443, 0.181, 0xe30924, 16, 10)
  m.oval(vec(0, 0.204, 0.393), 0.066, 0.173, 0.048, white, 8, 6)
  m.oval(vec(0, -0.071, 0.392), 0.066, 0.067, 0.048, white)
}

function finish(m: Model) {
  for (const s of [-1, 1]) {
    const pt = (y: number) => vec(s * 4.54, y, 0)
    for (let i = 0; i < 9; i++) m.rod(pt(i * 0.61), pt((i + 1) * 0.61), 0.202, i % 2 ? white : ocean, 10)
    m.disk(pt(-0.13), 0.62, 0.68, red)
    m.hoop(pt(0.29), 0.57, 0.133, cream)
    m.oval(pt(5.51), 0.35, 0.34, 0.34, gold)
    for (let i = 0; i < 3; i++) {
      const center = pt(4.49 + 0.51 * i).add(vec(s * (1.7 - 0.37 * i), 0, 0))
      m.rod(pt(3.12), center, 0.016, white, 4)
      m.oval(center, 0.417, 0.57, 0.433, [red, lemon, 0x0bd9f7][i], 12, 8)
    }
  }
  const ribbon = (x: number, y: number) => vec(x, 4 + 0.017 * x * x + y, 0)
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 24; i++) {
      m.patch(
        1,
        1,
        (u, v) => ribbon((i + u - 12) * 0.379, (row + v) * 0.37),
        (i + row) % 2 ? 0x092456 : white,
      )
    }
  for (let i = 0; i < 24; i++) {
    for (const y of [0, 1.11])
      m.rod(ribbon((i - 12) * 0.379, y), ribbon((i + 1 - 12) * 0.379, y), 0.078, lemon)
  }
  m.oval(vec(0, 5.11, 0), 0.777, 0.777, 0.221, 0xff9800, 18, 9)
  star(m, vec(0, 5.12, 0.206), 0.64, 0xff7600, lemon)
}
export type Prop = 'coin' | 'puffer' | 'ramp' | 'ring' | 'bar' | 'finish'
export function makeProp(kind: Prop) {
  const m = new Model()
  const draw = { coin, ramp, ring, puffer: fish, bar, finish }[kind]
  draw(m)
  return m.build(kind).children[0] as Mesh
}
