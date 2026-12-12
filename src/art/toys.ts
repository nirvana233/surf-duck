import type { Mesh, Vector3 } from 'three'
import { IslandMesh as Model, mix, shade, tau, vec } from './island-mesh'

/** Each prop has just one indexed geometry and one vertex-colour material for Batch. */
export type Toy = 'gem' | 'tentacle' | 'bumper' | 'spinner' | 'booster' | 'chest'

const { sin, cos } = Math
const lemon = 0xffeb49,
  gold = 0xffb317,
  amber = 0xf67805
const red = 0xff2424,
  cherry = 0xa8072c,
  white = 0xfffefa

/** Rounded moulding, in XY by default, or on the water with its face toward +Y. */
function plate(
  m: Model,
  at: Vector3,
  width: number,
  height: number,
  depth: number,
  radius: number,
  tint: number,
  turn = 0,
  flat = false,
) {
  const bevel = Math.min(depth * 0.36, radius * 0.88)
  const span = radius < 0.14 ? 3 : 4,
    sides = span * 4
  const ring = (n: number, inset: number, z: number) => {
    const corner = Math.floor(n / span)
    const a = ((corner + (n % span) / (span - 1)) * tau) / 4
    const x = (corner === 0 || corner === 3 ? 1 : -1) * (width / 2 - radius) + (radius - inset) * cos(a)
    const y = (corner < 2 ? 1 : -1) * (height / 2 - radius) + (radius - inset) * sin(a)
    const dx = x * cos(turn) - y * sin(turn),
      dy = y * cos(turn) + x * sin(turn)
    return (flat ? vec(dx, z, -dy) : vec(dx, dy, z)).add(at)
  }
  const d = depth / 2
  const profile = [
    [bevel, -d],
    [0, -d + bevel],
    [0, d - bevel],
    [bevel, d],
  ]
  m.patch(
    sides,
    3,
    (_u, _v, i, j) => ring(i, profile[j][0], profile[j][1]),
    (_u, v) => shade(tint, 0.54 + v * 0.53),
    true,
  )
  for (const s of [-1, 1]) {
    if (flat && s < 0) continue
    const mid = (flat ? vec(0, d * s, 0) : vec(0, 0, d * s)).add(at)
    m.patch(
      sides,
      1,
      (_u, v, i) => (v ? mid : ring(i, bevel, d * s)),
      (u, v) => shade(tint, s < 0 ? 0.55 : 1 + (1 - v) * sin(u * tau + 0.14) * 0.19),
      true,
    )
  }
}

function facet(m: Model, a: Vector3, b: Vector3, c: Vector3, color: number, gloss = 1) {
  m.patch(
    1,
    1,
    (u, v) => (v ? c : u ? b : a),
    (_, v) => shade(color, 1 + v * (gloss - 1)),
  )
}

function sparkle(m: Model, center: Vector3, r: number, tiltX = 0, tiltY = 0) {
  const point = (n: number) => {
    const x = 0.8 * sin((n * tau) / 8),
      y = cos((n * tau) / 8)
    return center.clone().addScaledVector(vec(x, y, x * tiltX + y * tiltY), n % 2 ? r * 0.29 : r)
  }
  const high = center.clone().add(vec(0, 0, r * 0.22))
  for (let i = 0; i < 8; i++) facet(m, point(i), point(i + 1), high, white, 2)
}

/** Split pavilion and crown facets with a fine gold girdle. */
function gem(m: Model) {
  const p = (i: number, r: number, y: number) => {
    const a = (tau * i) / 8
    return vec(sin(a) * r, y, cos(a) * r * 0.82)
  }
  const tip = vec(0, -0.54, 0)
  const bright = [0xff7aee, 0xff2498, 0xf50983, 0xff2dc7]
  const dark = [0xff067f, 0xee0263, 0xbd0166, 0xf30785]
  for (let i = 0; i < 8; i++) {
    const a = p(i, 0.605, 0.084),
      b = p(i + 1, 0.605, 0.084)
    const mid = p(i + 0.5, 0.385, -0.146)
    facet(m, a, b, mid, bright[i % 4])
    facet(m, a, mid, tip, dark[(i + 1) % 4], 2.1)
    facet(m, b, mid, tip, i === 7 ? 0xff53d2 : bright[(i + 3) % 4], 1.46)
    const l = p(i, 0.6, 0.136),
      r = p(i + 1, 0.6, 0.136)
    const u = p(i - 0.5, 0.414, 0.421),
      v = p(i + 0.5, 0.414, 0.421)
    facet(m, l, r, v, i === 7 ? 0xffcede : bright[(i + 2) % 4], 1.25)
    facet(m, l, u, v, i === 0 ? 0xff5dc2 : dark[i % 4], 1.44)
    facet(m, u, v, vec(0, 0.427, 0), i % 2 ? 0xff92dd : 0xffddfd)
    for (let j = 0; j < 3; j++) {
      const rings = [
        [0.595, 0.071],
        [0.621, 0.096],
        [0.621, 0.122],
        [0.593, 0.151],
      ]
      m.patch(1, 1, (s, t) => p(i + s, rings[j + t][0], rings[j + t][1]), [amber, gold, lemon][j])
    }
  }
  sparkle(m, vec(-0.267, 0.28, 0.367), 0.179, 0.38, -0.57)
  sparkle(m, vec(0.267, -0.018, 0.328), 0.086, -0.4, 0.63)
}

/** An asymmetric curl whose inner and outer contours tighten at different rates.
 * Cross sections are explicitly directed, so the tube does not fold in on itself. */
function tentacle(m: Model) {
  // [centre x, centre y, local horizontal axis (x,y), radius in z]
  const path = [
    [-0.066, -0.22, 1.06, 0.005, 0.893],
    [-0.138, 0.147, 1.01, 0.058, 0.888],
    [-0.299, 0.541, 0.87, 0.102, 0.796],
    [-0.37, 0.951, 0.77, 0.024, 0.696],
    [-0.357, 1.28, 0.684, -0.074, 0.619],
    [-0.23, 1.581, 0.588, -0.16, 0.559],
    [0.008, 1.83, 0.437, -0.283, 0.494],
    [0.326, 2.036, 0.338, -0.322, 0.441],
    [0.587, 2.254, 0.302, -0.246, 0.391],
    [0.741, 2.535, 0.349, -0.096, 0.355],
    [0.753, 2.819, 0.321, 0.092, 0.32],
    [0.634, 3.044, 0.243, 0.203, 0.28],
    [0.434, 3.175, 0.099, 0.232, 0.239],
    [0.211, 3.191, -0.04, 0.211, 0.213],
    [0.016, 3.117, -0.126, 0.142, 0.181],
    [-0.111, 2.971, -0.148, 0.045, 0.152],
    [-0.139, 2.837, -0.118, -0.043, 0.119],
    [-0.104, 2.753, -0.069, -0.058, 0.09],
    [-0.066, 2.719, -0.036, -0.049, 0.052],
    [-0.024, 2.697, 0, 0, 0],
  ]
  const skin = (i: number, a: number) => {
    const [x, y, dx, dy, r] = path[i]
    return vec(x + dx * sin(a), y + dy * sin(a), r * cos(a))
  }
  m.patch(
    16,
    path.length - 1,
    (u, _v, _i, j) => skin(j, u * tau),
    (u, v) => {
      const facing = cos(tau * u)
      if (facing > 0.75) return mix(0xff3522, 0xff6a36, (facing - 0.75) * 3)
      return mix(0xb40835, 0xff3522, Math.max(0, Math.min(1, 0.34 + 0.8 * facing + 0.25 * v)))
    },
    true,
  )
  // Raised yellow suction cups, with recessed tangerine centres.
  const cup = (i: number, a: number, r: number) => {
    const n = skin(i, a).sub(skin(i, 0).setZ(0)).normalize()
    const tangent = vec(0, 1, 0).cross(n).normalize()
    const up = n.clone().cross(tangent)
    const center = skin(i, a)
    const rim = [
      [0.81, -0.45],
      [1, 0.063],
      [0.91, 0.33],
      [0.691, 0.4],
      [0.585, 0.28],
      [0.516, 0.102],
      [0, 0.082],
    ]
    const colors = [0xe22712, 0xff7109, 0xffd624, 0xffff93, 0xffaa16, 0xe45305, 0x9a1634]
    m.patch(
      i < 8 ? 12 : 8,
      rim.length - 1,
      (u, _v, _i, j) => {
        const [w, h] = rim[j]
        return center
          .clone()
          .addScaledVector(n, h * r)
          .addScaledVector(tangent, w * r * cos(u * tau))
          .addScaledVector(up, w * r * sin(u * tau))
      },
      (_, v) => colors[Math.round(v * (rim.length - 1))],
      true,
    )
  }
  cup(1, 0.27, 0.33)
  cup(2, -0.394, 0.314)
  cup(3, 0.35, 0.29)
  cup(4, -0.333, 0.262)
  cup(5, 0.435, 0.242)
  cup(6, -0.256, 0.21)
  cup(7, 0.365, 0.199)
  cup(8, -0.311, 0.182)
  cup(9, 0.339, 0.165)
  cup(10, -0.29, 0.15)
  cup(11, 0.331, 0.13)
  cup(12, -0.22, 0.111)
  cup(13, 0.22, 0.094)
  cup(14, -0.29, 0.08)
  cup(15, 0.23, 0.062)
  // Flush spots and reflected highlights bend around the curl with the skin.
  const decal = (t: number, a: number, r: number, h: number, color: number) => {
    m.patch(
      10,
      1,
      (u, v) => {
        const y = t + (1 - v) * h * cos(u * tau)
        const i = Math.floor(y),
          angle = a + (1 - v) * r * sin(u * tau)
        const p = skin(i, angle).lerp(skin(i + 1, angle), y - i)
        return p.add(vec(0.019 * sin(angle), 0, 0.019))
      },
      color,
      true,
    )
  }
  for (const t of [1.18, 2, 2.81, 3.76, 5, 6.15, 7.21, 8.33, 9.38, 10.4, 11.41, 12.56]) {
    const a = t < 5.5 ? -0.94 : 0.97,
      r = Math.floor(t) % 2 ? 0.093 : 0.146
    decal(t, a, r, r * 1.61, 0xff9662)
  }
  decal(4.1, -0.724, 0.053, 0.647, 0xffb287)
  decal(11.35, 0.694, 0.112, 0.661, 0xffddbc)
}

function bumper(m: Model) {
  plate(m, vec(0, 1.423, 0), 2.34, 2.22, 0.62, 0.36, cherry)
  plate(m, vec(0, 1.47, 0.232), 2.018, 1.994, 0.353, 0.31, red)
  plate(m, vec(0, 0.218, 0), 2.58, 0.67, 1.09, 0.278, red)
  for (const s of [-1, 1]) {
    const x = s * 1.035
    for (let j = 0; j < 6; j++) {
      m.patch(
        12,
        1,
        (u, v) => {
          const t = j + v
          return vec(
            x + 0.262 * sin(u * tau),
            0.422 + t * 0.34 + (t > 0 && t < 6 ? 0.076 * cos(u * tau) : 0),
            0.438 * cos(u * tau),
          )
        },
        j % 2 ? white : red,
        true,
      )
    }
    for (const d of [-1, 1]) {
      m.patch(
        12,
        4,
        (u, v) => {
          const r = cos((v * tau) / 4)
          return vec(
            x + 0.262 * r * sin(u * tau),
            (d > 0 ? 2.462 : 0.422) + d * 0.238 * sin((v * tau) / 4),
            0.438 * r * cos(u * tau),
          )
        },
        red,
        true,
      )
    }
    m.oval(vec(x - 0.105, 2.592, 0.276), 0.049, 0.051, 0.07, 0xffbb8c, 8, 4)
    plate(m, vec(0, 1.42, 0.43), 1.813, 0.388, 0.106, 0.182, cherry, (s * tau) / 8)
    plate(m, vec(0, 1.485, 0.499 + s * 0.003), 1.767, 0.347, 0.125, 0.164, white, (s * tau) / 8)
    for (let i = 0; i < 2; i++) {
      plate(m, vec(s * (0.654 + i * 0.301), 0.231, 0.537), 0.154, 0.362, 0.052, 0.059, white, -0.48 * s)
    }
  }
}

function spinner(m: Model) {
  // Diagonal candy stripes follow the shaft as it rotates in world space.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      m.patch(
        12,
        1,
        (u, v) => {
          const a = u * tau
          const t = j + v
          return vec(
            s * (0.33 + 0.271 * t + (t > 0 && t < 8 ? 0.118 * cos(a) : 0)),
            0.263 * cos(a),
            0.263 * sin(a),
          )
        },
        j % 2 ? white : 0xff420b,
        true,
      )
    }
    const cap = [
      [2.449, 0.259],
      [2.484, 0.302],
      [2.56, 0.302],
      [2.58, 0.31],
      [2.755, 0.31],
      [2.853, 0.27],
      [2.9, 0.146],
      [2.9, 0],
    ]
    const paint = [amber, lemon, gold, red, red, red, 0xff5023, red]
    m.patch(
      12,
      cap.length - 1,
      (u, _v, _i, j) => {
        const [x, r] = cap[j]
        return vec(x * s, r * cos(u * tau), r * sin(u * tau))
      },
      (_, v) => paint[Math.round(v * (cap.length - 1))],
      true,
    )
  }
  const colors = [cherry, cherry, cherry, red, red, white, white, red, red, gold, lemon, lemon, red, red]
  m.lathe(
    vec(0, 0, 0),
    [
      [0, -0.519],
      [0.472, -0.519],
      [0.531, -0.419],
      [0.556, -0.301],
      [0.556, 0.004],
      [0.586, 0.024],
      [0.586, 0.126],
      [0.556, 0.146],
      [0.556, 0.232],
      [0.531, 0.336],
      [0.504, 0.395],
      [0.442, 0.395],
      [0.415, 0.377],
      [0, 0.377],
    ],
    (_, v) => colors[Math.round(v * (colors.length - 1))],
  )
  for (let j = 0; j < 3; j++) {
    const top = (a: number, r: number) =>
      vec(r * sin(((j + a) * tau) / 3), 0.399, r * cos(((j + a) * tau) / 3))
    m.patch(6, 1, (u, v) => top(0.62 * u, 0.231 + v * 0.089), white)
    facet(m, top(0.589, 0.133), top(0.592, 0.401), top(0.935, 0.23), white)
  }
}

function booster(m: Model) {
  const pad = (w: number, h: number, y: number, thick: number, r: number, color: number) =>
    plate(m, vec(0, y, 0), w, h, thick, r, color, 0, true)
  pad(2.5, 3, 0.038, 0.229, 0.292, 0x083fbd)
  pad(2.5, 3, 0.13, 0.151, 0.249, gold)
  pad(2.257, 2.82, 0.183, 0.103, 0.19, 0x006ee7)
  m.patch(
    1,
    3,
    (u, v) => vec((u - 0.5) * 1.907, 0.246, (v - 0.5) * 2.768),
    (_, v) => mix(0x00f1ff, 0x007eed, v),
  )
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      m.patch(
        10,
        1,
        (_u, v, i) => {
          const a = (Math.floor(i / 5) + (i % 5) / 4) * Math.PI
          const z = (i < 5 ? 0.117 : -0.117) + 0.051 * sin(a)
          return vec(s * 1.061 + 0.052 * (1 - v) * cos(a), 0.249, (j - 2) * 0.535 + (1 - v) * z)
        },
        j % 2 ? lemon : white,
        true,
      )
    }
    for (const z of [-0.497, 0.484]) {
      for (const [h, offset, tint] of [
        [0.267, 0.073, 0x006dc9],
        [0.277, 0, white],
      ]) {
        m.patch(1, 1, (u, v) => vec(s * 0.86 * u, h, z + offset + u * 0.562 + v * 0.48 - 0.519), tint)
      }
    }
  }
}

/** A gold-banded treasure chest with a half-barrel lid and a raised keyhole. */
function chest(m: Model) {
  const wood = 0xe55b03,
    mahogany = 0x87301d
  plate(m, vec(0, 0.398, 0), 1.503, 0.803, 0.945, 0.093, mahogany)
  for (const y of [0.26, 0.499]) plate(m, vec(0, y, 0.034), 1.518, 0.213, 0.946, 0.055, wood)
  for (const [y, tint] of [
    [0.091, gold],
    [0.699, amber],
    [0.85, gold],
  ]) {
    plate(m, vec(0, y, 0), 1.59, 0.159, 1.072, 0.067, tint)
  }
  const arch = (x: number, r: number, a: number) => vec(x, 0.81 + sin(a) * r, cos(a) * r)
  for (let j = 0; j < 5; j++) {
    m.patch(
      1,
      4,
      (u, v) => arch(u * 1.5 - 0.75, 0.528, ((j + v) * Math.PI) / 5),
      j % 2 ? 0xff8412 : 0xffa613,
    )
  }
  for (const s of [-1, 1]) {
    m.patch(1, 16, (u, v) => arch(s * 0.754, 0.528 * u, v * Math.PI), wood)
    const x = s * 0.586
    // Brass straps wrap continuously around the lid.
    const strip = [
      [-0.115, 0.517],
      [-0.115, 0.568],
      [-0.088, 0.592],
      [0.088, 0.592],
      [0.115, 0.568],
      [0.115, 0.517],
    ]
    m.patch(
      strip.length - 1,
      16,
      (_u, v, i) => arch(x + strip[i][0], strip[i][1], v * Math.PI),
      (u, v) => mix(amber, lemon, Math.min(1, sin(u * Math.PI) * 0.74 + sin(v * Math.PI) * 0.35)),
    )
    plate(m, vec(x, 0.435, 0.511), 0.23, 0.791, 0.141, 0.057, gold)
    for (const y of [0.209, 0.557, 0.9]) m.oval(vec(x, y, 0.581), 0.047, 0.047, 0.034, lemon, 8, 5)
    m.oval(vec(s * 0.75, 0.419, 0), 0.05, 0.164, 0.164, gold, 8, 6)
  }
  plate(m, vec(0, 0.699, 0.549), 0.536, 0.574, 0.168, 0.104, mahogany)
  plate(m, vec(0, 0.727, 0.624), 0.476, 0.535, 0.119, 0.091, lemon)
  m.oval(vec(0, 0.784, 0.682), 0.121, 0.119, 0.036, 0x451431, 14, 7)
  m.patch(1, 1, (u, v) => vec((u - 0.5) * (0.185 - 0.102 * v), 0.537 + 0.196 * v, 0.692), 0x451431)
  sparkle(m, vec(-0.576, 1.244, 0.446), 0.127, 0, -1.05)
}

export function makeToy(kind: Toy): Mesh {
  const m = new Model()
  const draw = { gem, tentacle, bumper, spinner, booster, chest }[kind]
  draw(m)
  const mesh = m.build(kind).children[0] as Mesh
  mesh.name = kind
  return mesh
}
