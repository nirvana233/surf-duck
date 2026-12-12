import { Sculpture, type XYZ, type Section, PI, TAU, cos, sin, sqrt, sphere } from './duck-mesh'
import { PAINTS } from './duck-paint'
import { badge } from './duck-badge'

export function body(skin: number) {
  const c = PAINTS[skin]
  const mesh = new Sculpture()
  mesh.grid(44, 24, (u, v) => {
    // Pull a smooth raised tail out of the body itself. Concentrating rings
    // towards the back keeps the curve round from the chase camera.
    const [x, y, z] = sphere(u - 0.074 * sin(u * TAU), v)
    const tail = Math.max(0, z) ** 13
    const p: XYZ = [
      0.489 * x + tail * 0.035,
      0.311 + y * 0.277 + 0.215 * tail,
      z * 0.572 + 0.088 + 0.091 * tail,
    ]
    const shadow = 0.51 * Math.max(0, y) ** 1.22 + 0.78 * Math.max(0, -y) ** 2.4
    const belowWing = Math.max(0, 1 - Math.hypot((Math.abs(x) - 0.91) * 2, z * 1.8, (y - 0.2) * 1.26))
    return [p, c.down, 1 - shadow - belowWing * 0.39, 0.45]
  })
  scarf(mesh, skin)
  return mesh.geometry()
}

export function wing(skin: number, side: number) {
  const c = PAINTS[skin]
  const mesh = new Sculpture()
  for (let j = 0; j < 3; j++) {
    const o = j - 1
    const cross = j === 1 ? 0.471 : 0.402
    const line: Section[] = []
    for (let i = 0; i <= 11; i++) {
      const t = i / 11
      const k = 0.5 - 0.5 * cos(PI * t)
      const s = sin(t * PI) * (1.13 - 0.42 * k)
      line.push([
        side * (-0.052 + cross * k),
        0.199 * k ** 1.18 - 0.051 * o * k,
        0.161 * k ** 1.62 + 0.15 * o * k,
        0.119 * s,
        0.138 * s,
      ])
    }
    mesh.loft(line, [0, 1, 0], c.wing, 0.38, 14, (p, t) => [p, c.wing, 0.68 + 0.34 * sin(t * 1.75), 0.4])
  }
  return mesh.geometry()
}

function scarf(mesh: Sculpture, skin: number) {
  const c = PAINTS[skin]
  mesh.grid(
    40,
    18,
    (u, t) => {
      const a = TAU * u,
        b = TAU * t
      const y = 0.52 + 0.075 * sin(b) + 0.031 * cos(a) + 0.019 * sin(a * 2)
      const fold = 0.064 * cos(b) + 0.011 * sin(5 * b + a)
      const p: XYZ = [(0.366 + fold) * sin(a), y, (0.411 + fold) * cos(a) - 0.046]
      const shade = 0.69 + 0.214 * cos(b) - 0.19 * sin(b) + 0.097 * sin(5 * b + a)
      return [p, c.scarf, shade, 0.51]
    },
    true,
    true,
  )
  const knot: XYZ = [-0.198, 0.546, 0.328]
  mesh.ball(knot, [0.091, 0.075, 0.098], c.scarf, 0.45, 16, 10)
  // Front tuck, with a little loose end resting on the breast.
  mesh.loft(
    [
      [-0.253, 0.51, -0.417, 0.032, 0.027],
      [-0.238, 0.474, -0.432, 0.037, 0.029],
      [-0.225, 0.448, -0.441, 0.05, 0.026],
      [-0.211, 0.42, -0.45, 0.056, 0.025],
      [-0.197, 0.384, -0.461, 0.049, 0.019],
      [-0.19, 0.352, -0.465, 0.025, 0.012],
      [-0.19, 0.332, -0.461, 0, 0],
    ],
    [1, 0, 0],
    c.scarf,
    0.5,
    12,
    (p, t, a) => {
      p[2] += 0.011 * cos(a * 2 + t * 3) * sin(t * PI)
      return [p, c.scarf, 0.69 + 0.27 * t, 0.51]
    },
  )
  mesh.ball([-0.252, 0.491, -0.417], [0.066, 0.061, 0.056], c.scarf, 0.5, 16, 10)

  for (let j = 0; j <= 1; j++) {
    const rail: Section[] = []
    for (let i = 0; i <= 18; i++) {
      const t = i / 18
      const reach = j ? 0.457 : 0.248
      const width = (0.048 + 0.044 * sin(t * PI)) * sqrt(1 - t ** 3)
      const y = 0.545 + (0.198 - 0.091 * j) * t + 0.049 * sin(6.7 * t - 0.47 * j)
      rail.push([
        knot[0] - reach * t - 0.017 * sin(7 * t),
        y,
        knot[2] + (0.717 - 0.188 * j) * t,
        width,
        0.023 * sqrt(1 - t),
      ])
    }
    mesh.loft(rail, [1, j ? -0.42 : 0.19, 0], c.scarf, 0.4, 10, (p, t, a) => {
      p[1] += 0.012 * sin(a * 3 + t * 2) * sin(t * PI)
      return [p, c.scarf, 0.96 + 0.06 * sin(a * 3), 0.47, t * (j ? 1 : -1)]
    })
  }
}

const deckWidth = (z: number) => 0.457 * Math.max(0, 1 - z * z) ** 0.405 * (1 - z * 0.04)
const rocker = (z: number) => 0.049 + (z < 0 ? 0.145 : 0.028) * z ** 4
const superellipse = (x: number) => Math.sign(x) * Math.abs(x) ** 0.66

export function board(skin: number) {
  const mesh = new Sculpture()
  const c = PAINTS[skin]
  // Each band includes two very close rows to keep the printed borders crisp,
  // leaving the rail normals continuous. Both deck and underside have stripes.
  const bands: [number, number, number][] = []
  for (const s of [-1, 1]) {
    const print = (a: number, b: number, ink: number) => {
      const offset = skin === 0 && s === -1 ? -0.069 : 0
      bands.push(s > 0 ? [a, b, ink] : [-b - offset, -a - offset, ink])
    }
    switch (skin) {
      case 1:
        print(0.69, 0.765, c.stripe)
        print(0.796, 0.922, c.decal)
        break
      case 2:
        print(0.684, 0.721, c.stripe)
        print(0.768, 0.812, c.stripe)
        print(0.861, 0.91, c.stripe)
        break
      case 3:
        print(0.679, 0.708, c.decal)
        print(0.761, 0.879, c.stripe)
        break
      case 4:
        print(0.711, 0.824, c.stripe)
        print(0.883, 0.992, c.decal)
        break
      case 5:
        print(0.677, 0.789, c.stripe)
        print(0.82, 0.852, c.decal)
        break
      default:
        print(0.676, 0.729, c.stripe)
        print(0.773, 0.875, c.stripe)
    }
  }
  const zRows = Array.from({ length: 29 }, (_, i) => -cos((i * PI) / 28)).filter(
    (z) => !bands.some(([a, b]) => Math.abs(z - a) < 0.004 || Math.abs(z - b) < 0.004),
  )
  bands.forEach(([a, b]) => zRows.push(a - 0.002, a, b, b + 0.002))
  zRows.sort((a, b) => a - b)

  mesh.grid(22, zRows.length - 1, (u, t) => {
    const angle = u * TAU
    const p = zRows[Math.round(t * (zRows.length - 1))]
    const f = superellipse(cos(angle))
    const bevel = superellipse(sin(angle))
    const wave = [
      0,
      0.088 * sin(f * PI),
      0.197 * f,
      0.226 * Math.abs(f),
      0.078 * f,
      -0.215 * Math.abs(f),
    ][skin]
    const z = p * (1 + 1.58 * wave * (1 - p * p))
    const x = deckWidth(z) * f
    const y = rocker(z) + 0.055 * bevel * Math.min(1, sqrt((1 - z * z) * 21))
    const d = Math.hypot((x + 0.014) / 0.47, (z - 0.088) / 0.53)
    const shade = Math.min(1, 0.14 + 0.68 * d ** 2)
    const stripe = bands.find(([a, b]) => p >= a && p <= b)
    const base = Math.abs(f) > 0.99 && skin !== 0 && Math.abs(p) < 0.93 ? c.stripe : c.deck
    return [
      [x, y, z * 1.069],
      stripe?.[2] ?? base,
      bevel > 0 ? shade : 1,
      0.83 - 0.72 * Math.max(0, bevel),
    ]
  })
  if (skin !== 0) {
    // A painted badge on each end of the deck.
    for (const side of [-1, 1]) {
      badge(
        mesh,
        skin,
        (x, y, h) => {
          const z = (0.535 - y) * side
          return [-side * x, rocker(z) + h, z * 1.069]
        },
        0.083,
        0.057,
        skin === 5 || skin === 1 ? c.stripe : c.decal,
        0.0015,
      )
    }
  }
  return mesh.geometry()
}
