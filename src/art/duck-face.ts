import { Sculpture, type XYZ, TAU, PI, blend, cos, sin, sqrt, sphere } from './duck-mesh'
import { PAINTS } from './duck-paint'
import { badge, type Patch } from './duck-badge'

/** A chubby sphere, wider below the eyes. Accessories use the same surface. */
function cheek(x: number, y: number, z: number, h: number): XYZ {
  return [x * (0.473 - 0.046 * y + h), y * (0.424 + h), z * (0.445 - 0.029 * y + h)]
}

/** Map offsets in the tangent plane onto the curved head at a given lat/lon. */
function mount(yaw: number, pitch: number) {
  const l = sin(yaw),
    c = cos(yaw),
    s = sin(pitch),
    w = cos(pitch)
  return (x: number, y: number, rise: number) => {
    const inv = 1 / sqrt(1 + x * x + y * y)
    const d = (w - y * s) * inv
    return cheek(l * d + x * c * inv, (s + y * w) * inv, -c * d + x * l * inv, rise)
  }
}

function highlight(mesh: Sculpture, put: Patch, x: number, y: number, r: number, h: number) {
  mesh.grid(14, 1, (u, t) => {
    const a = TAU * u
    return [put(x + r * cos(a) * t, y + r * sin(a) * t, h), 0xffffff, 1, -1]
  })
}

function strapPitch(yaw: number) {
  return 0.395 + 0.211 * cos(yaw)
}

export function head(skin: number) {
  const mesh = new Sculpture()
  const paint = PAINTS[skin]
  mesh.grid(48, 30, (u, v) => {
    const [x, y, z] = sphere(u, v)
    const yaw = Math.abs(u - 0.5) * TAU
    const pitch = (v - 0.5) * PI
    // Contact under the rubber goggle strap, lenses and neckerchief.
    const underStrap = Math.max(0, 1 - 6 * Math.abs(strapPitch(yaw) - 0.11 - pitch))
    const lensDist = Math.hypot((yaw - 0.57) * 0.72, (pitch - 0.7) * 1.17)
    const underLens = Math.max(0, 1 - 6.5 * Math.abs(lensDist - 0.356))
    const contact = yaw > 1.1 ? underStrap : underLens
    const chin = Math.min(1, Math.max(0, (-y - 0.62) * 2.4))
    const bill = Math.max(0, 1 - Math.hypot(1.65 * yaw, 1.85 * (pitch + 0.205)))
    return [cheek(x, y, z, 0), paint.down, 1 - 0.33 * chin - 0.34 * contact - 0.45 * bill, 0.49]
  })

  for (const side of [-1, 1]) {
    const cheekSpot = mount(side * 0.735, -0.112)
    mesh.grid(24, 5, (u, t) => {
      const a = TAU * u
      const blush = skin === 5 ? 0xc0454a : 0xff756e
      return [
        cheekSpot(0.165 * cos(a) * t, 0.156 * sin(a) * t, 0.002),
        blend(blush, paint.down, Math.max(0, (t - 0.64) / 0.36)),
        1,
        0.27,
      ]
    })
    if (skin === 4) {
      const patch = mount(0.442 * side, 0.05)
      mesh.grid(24, 4, (u, t) => {
        const a = TAU * u
        const y = 0.31 * sin(a) * t
        return [patch(0.247 * cos(a) * t - 0.21 * side * y, y, 0.004), 0x243044, 1, 0.16]
      })
    }
    lens(mesh, side, skin)
  }
  strap(mesh, skin)
  bill(mesh)
  crest(mesh, skin)
  return mesh.geometry()
}

export function eyes(skin: number) {
  const mesh = new Sculpture()
  for (const side of [-1, 1]) {
    const put = mount(0.443 * side, 0.123)
    mesh.grid(26, 7, (u, t) => {
      const a = TAU * u
      const sclera = t === 1 ? 0x421827 : t > 0.84 ? 0xf4e0df : 0xfffcf7
      return [put(0.191 * cos(a) * t, 0.238 * sin(a) * t, 0.009 + 0.013 * (1 - t * t)), sclera, 1, 0.18]
    })
    mesh.grid(26, 6, (u, t) => {
      const a = TAU * u
      const y = sin(a) * t
      const iris =
        t > 0.9 ? 0x210d19 : blend(0x220f19, skin === 5 ? 0xffb720 : 0xa94913, -0.24 - 1.35 * y)
      return [
        put(0.135 * cos(a) * t - 0.026 * side, 0.194 * y - 0.014, 0.015 + 0.018 * (1 - t * t)),
        iris,
        1,
        0.14,
      ]
    })
    highlight(mesh, put, 0.034 - 0.026 * side, 0.067, 0.049, 0.034)
    highlight(mesh, put, -0.055 - 0.026 * side, 0.004, 0.016, 0.034)
  }
  // Blink by scaling around the eye line, without touching the head.
  return mesh.geometry().translate(0, -0.052, 0)
}

export function closedEyes(skin: number) {
  const mesh = new Sculpture()
  const ink = skin === 4 || skin === 5 ? 0xfffcf8 : 0x271220
  for (const side of [-1, 1]) {
    const put = mount(0.443 * side, 0.123)
    mesh.grid(
      14,
      2,
      (u, t) => {
        const x = 2 * u - 1
        const y = 0.072 * (1 - x * x) - 0.038 + (0.5 - t) * 0.059 * sqrt(1.012 - x * x)
        return [put(0.152 * x, y, 0.009), ink, 1, -1]
      },
      false,
    )
  }
  return mesh.geometry()
}

function lens(mesh: Sculpture, side: number, skin: number) {
  const c = PAINTS[skin]
  const put = mount(0.57 * side, 0.706)
  const w = 0.395,
    h = 0.244
  mesh.grid(
    32,
    10,
    (u, v) => {
      const a = u * TAU,
        b = v * TAU
      const x = (w + 0.065 * cos(b)) * cos(a),
        y = (h + 0.062 * cos(b)) * sin(a)
      const rim = blend(c.edge, c.frame, 0.71 - 0.55 * sin(b))
      return [put(x, y, 0.029 - 0.041 * sin(b)), rim, 1, 0.94]
    },
    true,
    true,
  )
  mesh.grid(32, 10, (u, r) => {
    const a = u * TAU
    const y = r * sin(a)
    const glass = blend(c.glass, c.edge, 0.13 + 0.58 * y + 0.36 * r ** 4)
    const sky = y > -0.31 ? blend(glass, 0xffffff, 0.13) : blend(c.glass, c.frame, 0.31)
    return [
      put(r * (w - 0.038) * cos(a), y * (h - 0.033), 0.034 + 0.061 * (1 - r * r)),
      sky,
      0.985 - 0.28 * r ** 4,
      0.69,
    ]
  })
  // A small reflected cloud, wrapped along the convex lens.
  mesh.grid(
    18,
    2,
    (u, t) => {
      const x = -0.264 + u * 0.306
      const y =
        -0.063 + (1 - t) * (0.052 + 0.014 * cos(23 * u) + 0.021 * sin(PI * u)) * (0.037 + sin(PI * u))
      const r2 = (x / (w - 0.038)) ** 2 + (y / (h - 0.033)) ** 2
      return [put(x, y, 0.037 + 0.061 * (1 - r2)), blend(c.glass, 0xffffff, 0.52 + 0.29 * t), 1, -1]
    },
    false,
  )
  // A broad sky reflection and a specular pinprick.
  mesh.grid(20, 3, (u, t) => {
    const x = 0.129 + t * 0.094 * cos(TAU * u)
    const y = 0.046 + t * 0.043 * sin(TAU * u) - 0.29 * (x - 0.129)
    const r2 = (x / (w - 0.038)) ** 2 + (y / (h - 0.033)) ** 2
    return [put(x, y, 0.038 + 0.062 * (1 - r2)), blend(0xffffff, c.glass, t ** 5 * 0.73), 1, -0.1]
  })
  highlight(mesh, put, -0.016, 0.083, 0.025, 0.092)
}

function strap(mesh: Sculpture, skin: number) {
  const c = PAINTS[skin]
  const profile = [
    [-0.141, -0.012],
    [-0.143, 0.012],
    [-0.132, 0.026],
    [-0.105, 0.028],
    [-0.087, 0.024],
    [-0.056, 0.025],
    [0.056, 0.025],
    [0.087, 0.024],
    [0.105, 0.028],
    [0.132, 0.026],
    [0.143, 0.012],
    [0.141, -0.012],
  ]
  mesh.grid(
    36,
    profile.length - 1,
    (u, t) => {
      const yaw = 0.81 + (1 - u) * (TAU - 1.62)
      const [dh, h] = profile[Math.round(t * (profile.length - 1))]
      const end = Math.max(0, 1 - Math.min(u, 1 - u) * 12)
      const pitch = strapPitch(yaw) + dh * (1 - end * 0.58) + 0.117 * end
      const p = cheek(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch), h)
      return [p, Math.abs(dh) > 0.107 ? c.edge : c.frame, 1, 0.56]
    },
    false,
  )

  for (const side of [-1, 1]) {
    const buckle = mount(1.19 * side, strapPitch(1.19))
    mesh.grid(20, 5, (u, t) => {
      const a = TAU * u
      const i = Math.round(t * 5)
      const r = [0, 0.68, 0.87, 0.993, 1, 0.954][i]
      const h = [0.048, 0.047, 0.044, 0.036, 0.012, -0.006][i]
      const rounded = (x: number) => Math.sign(x) * Math.abs(x) ** 0.42 * r
      return [
        buckle(0.062 * rounded(cos(a)), 0.171 * rounded(sin(a)), h),
        t < 0.5 ? c.frame : c.edge,
        1,
        0.7,
      ]
    })
  }
  mesh.loft(
    [
      [-0.081, 0.26, -0.329, 0.032, 0.033],
      [-0.058, 0.286, -0.352, 0.033, 0.047],
      [-0.031, 0.301, -0.36, 0.031, 0.048],
      [0, 0.305, -0.36, 0.029, 0.047],
      [0.031, 0.301, -0.36, 0.031, 0.048],
      [0.058, 0.286, -0.352, 0.033, 0.047],
      [0.081, 0.26, -0.329, 0.032, 0.033],
    ],
    [0, 1, 0],
    c.frame,
    0.66,
    12,
  )

  // The emblem is sized for the small rear-view camera.
  const back = mount(PI, strapPitch(PI))
  mesh.grid(28, 5, (u, v) => {
    const a = TAU * u
    const edge = v > 0.7
    const rise = v > 0.95 ? 0.012 : 0.052 - 0.008 * v
    return [back(0.211 * cos(a) * v, 0.21 * sin(a) * v, rise), edge ? c.edge : c.frame, 1, 0.7]
  })
  badge(mesh, skin, back, 0.145, 0.054, skin === 5 ? 0x783327 : skin === 4 ? 0xfffaf7 : 0xffe038)
}

function crest(mesh: Sculpture, skin: number) {
  const c = PAINTS[skin]
  if (skin === 5) {
    crown(mesh)
    return
  }
  if (skin === 4) {
    for (const side of [-1, 1]) {
      mesh.ball([0.304 * side, 0.337, 0.035], [0.135, 0.131, 0.089], c.tuft, 0.34, 22, 14)
      mesh.ball([0.306 * side, 0.336, -0.01], [0.094, 0.094, 0.054], 0x5a4560, 0.3)
    }
    return
  }
  for (const side of [-1, 1]) {
    mesh.loft(
      [
        [side * 0.045, 0.36, -0.032, 0.065, 0.07],
        [side * 0.07, 0.399, -0.013, 0.076, 0.095],
        [side * 0.104, 0.452, 0.009, 0.072, 0.085],
        [side * 0.142, 0.492, 0.039, 0.062, 0.064],
        [side * 0.182, 0.517, 0.074, 0.048, 0.048],
        [side * 0.215, 0.524, 0.111, 0.029, 0.032],
        [side * 0.242, 0.518, 0.145, 0.011, 0.012],
        [side * 0.248, 0.512, 0.155, 0, 0],
      ],
      [1, 0, 0],
      c.tuft,
    )
  }
  mesh.loft(
    [
      [0, 0.36, -0.048, 0.064, 0.085],
      [0, 0.41, -0.048, 0.089, 0.094],
      [0, 0.477, -0.039, 0.102, 0.088],
      [0.01, 0.534, -0.013, 0.099, 0.08],
      [0.026, 0.58, 0.029, 0.085, 0.066],
      [0.048, 0.607, 0.083, 0.067, 0.053],
      [0.07, 0.615, 0.138, 0.048, 0.038],
      [0.088, 0.61, 0.187, 0.031, 0.022],
      [0.102, 0.598, 0.223, 0.013, 0.011],
      [0.108, 0.587, 0.241, 0, 0],
    ],
    [1, 0, 0],
    c.tuft,
    0.44,
    20,
    (p, t) => [p, blend(c.tuft, c.down, 0.57), 0.89 + 0.13 * t, 0.5],
  )

  if (skin === 1) {
    badge(mesh, 1, mount(-2.22, 0.888), 0.181, 0.013, 0xff9f14)
    badge(mesh, 1, mount(-2.22, 0.888), 0.111, 0.026, 0xffe334)
  }
  if (skin === 3) {
    for (const s of [-1, 1]) badge(mesh, 3, mount(s * 2.42, 0.91), 0.171, 0.011, c.decal)
  }
  if (skin === 2) {
    for (const s of [-1, 1]) {
      mesh.ball([s * 0.092, 0.453, 0.154], [0.088, 0.075, 0.053], c.frame, 0.42)
    }
    mesh.ball([0, 0.443, 0.188], [0.056, 0.056, 0.052], c.scarf, 0.5)
  }
}

function crown(mesh: Sculpture) {
  const rows = [
    [0.157, 0.369, 0],
    [0.179, 0.399, 0],
    [0.184, 0.42, 0],
    [0.175, 0.434, 0],
    [0.181, 0.48, 0],
    [0.211, 0.497, 0.132],
    [0.188, 0.485, 0.119],
    [0.152, 0.416, 0],
    [0.145, 0.38, 0],
  ]
  mesh.grid(36, rows.length - 1, (u, t) => {
    const [r, y, crownHeight] = rows[Math.round(t * (rows.length - 1))]
    const a = TAU * u
    const top = ((1 + cos(6 * a)) / 2) ** 2
    return [
      [r * sin(a), y + top * crownHeight, r * cos(a) + 0.027],
      t <= 0.63 ? 0xffc71b : 0xc0681c,
      1,
      1.1,
    ]
  })
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    mesh.ball([0.21 * sin(a), 0.627, 0.21 * cos(a) + 0.027], [0.026, 0.026, 0.026], 0xffdb4d, 0.9, 10, 6)
    mesh.ball(
      [0.186 * sin(a), 0.473, 0.186 * cos(a) + 0.027],
      [0.031, 0.04, 0.031],
      i % 3 === 0 ? 0xff2655 : 0x3dcdff,
      1,
      10,
      6,
    )
  }
}

function bill(mesh: Sculpture) {
  function lip(u: number) {
    const a = PI * (u - 0.5)
    const s = sin(a),
      d = Math.max(0, cos(a))
    return {
      x: 0.184 * s,
      front: -0.417 - 0.138 * d ** 1.14,
      upper: -0.096 + 0.091 * d ** 4 + 0.017 * (1 - d) ** 3,
      lower: -0.081 - 0.119 * d ** 1.29,
      d,
    }
  }

  // The upper and lower lips meet around a dark curved mouth cavity.
  mesh.grid(
    28,
    8,
    (u, t) => {
      const { x, front, upper, lower, d } = lip(u)
      const dz = 0.079 * sin(t * PI) * d ** 1.5
      return [[x, upper + (lower - upper) * t, front + dz], blend(0x620c14, 0x9f291c, t), 0.87, 0.01]
    },
    false,
  )

  // z/y pairs follow the rounded cross-section of the bill.
  const shell = [
    [0.205, 0.013],
    [0.205, 0.072],
    [0.126, 0.065],
    [0.065, 0.042],
    [0.028, 0.032],
    [0.002, 0.03],
    [-0.012, 0.026],
    [-0.025, 0.016],
    [-0.03, 0.002],
    [-0.027, -0.01],
    [-0.019, -0.019],
    [-0.008, -0.025],
    [0.009, -0.025],
    [0.024, -0.02],
    [0.061, -0.015],
    [0.162, 0.003],
  ]
  for (const up of [true, false]) {
    mesh.grid(
      28,
      shell.length,
      (u, t) => {
        const { x, front, upper, lower, d } = lip(u)
        const [z, h] = shell[Math.round(t * shell.length)]
        const k = 0.74 + 0.26 * d
        const y = (up ? upper : lower) + h * k * (up ? 1 : -0.71)
        const lift = z >= 0 ? z * (0.25 + 0.75 * d) : z * k
        const shade = Math.min(1, 1.08 - z * 1.22)
        return [[x, y, front + lift], up ? 0xff7b0e : 0xff700a, shade, 0.78]
      },
      false,
      true,
      !up,
    )
  }
  mesh.ball([0, -0.152, -0.489], [0.099, 0.069, 0.063], 0xff616f, 0.22, 22, 12)
  for (const s of [-1, 1]) {
    mesh.ball([s * 0.182, -0.082, -0.418], [0.023, 0.022, 0.025], 0xff7811)
    mesh.ball([s * 0.054, 0.022, -0.49], [0.012, 0.007, 0.017], 0xb83f0a, 0.26, 10, 6)
  }
}
