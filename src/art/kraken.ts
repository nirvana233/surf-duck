import { Group, Mesh, Vector3 } from 'three'
import { Sculpture, TAU, PI, sin, cos, sphere, blend, toyMaterial, type XYZ } from './duck-mesh'
import { badge } from './duck-badge'

const ink = 0x251129,
  gold = 0xffc326,
  cream = 0xffffed
const paints = [
  { skin: 0xff4346, low: 0xbb1045, rim: 0xff9060, lip: 0xffa04d, cheek: 0xff8566 },
  { skin: 0xff54ae, low: 0xaf1d75, rim: 0xffae72, lip: 0xff8b4f, cheek: 0xffb6b7 },
  { skin: 0xff7924, low: 0xca2832, rim: 0xffd053, lip: 0xfb3746, cheek: 0xff3f51 },
  { skin: 0x9743fb, low: 0x4e1bba, rim: 0xf474dd, lip: 0xf84d95, cheek: 0xff5eac },
]
type Paint = (typeof paints)[number]
type Node = [number, number, number, number]

// Each curling arm is a tapered spline. The local frame also wraps the suckers
// around the bend, with the lighter underside gradually turning into view.
function arm(m: Sculpture, side: number, paint: Paint, path: Node[], cups: number) {
  const sample = (t: number) => {
    const p = t * (path.length - 1)
    const j = Math.min(path.length - 2, Math.floor(p))
    const f = p - j
    const a = path[Math.max(0, j - 1)],
      b = path[j],
      c = path[j + 1],
      d = path[Math.min(path.length - 1, j + 2)]
    const spline = (i: number) => {
      const p = c[i] - a[i],
        q = 2 * a[i] - 5 * b[i] + 4 * c[i] - d[i],
        r = 3 * (b[i] - c[i]) + d[i] - a[i]
      return b[i] + 0.5 * f * (p + f * (q + f * r))
    }
    return { origin: new Vector3(spline(0), spline(1), spline(2)), radius: spline(3) }
  }
  const frame = (t: number) => {
    const { origin, radius } = sample(t)
    const tangent = sample(Math.min(1, t + 0.001))
      .origin.sub(sample(Math.max(0, t - 0.001)).origin)
      .normalize()
    const normal = new Vector3(-tangent.y, tangent.x, 0).normalize()
    const depth = tangent.clone().cross(normal)
    function place(a: number, scale: number, along = 0, across = 0): XYZ {
      const p = origin
        .clone()
        .addScaledVector(normal, cos(a) * radius * scale - sin(a) * across)
        .addScaledVector(depth, sin(a) * radius * scale + cos(a) * across)
        .addScaledVector(tangent, along)
      return [side * p.x, p.y, p.z]
    }
    return { radius, place, belly: 1.32 - 0.72 * t }
  }
  const slices = (path.length - 1) * 3
  const rail = Array.from({ length: slices + 1 }, (_, i) => frame(i / slices))
  m.grid(
    10,
    slices,
    (u, t) => {
      const a = u * TAU
      const { place, belly } = rail[Math.round(t * slices)]
      const shadow = Math.max(0, (cos(a - belly) - 0.68) / 0.32)
      const skin = blend(paint.low, paint.skin, 0.2 + 2.2 * t)
      return [place(a, 1), blend(skin, paint.rim, 0.84 * shadow), 0.76 + Math.min(0.24, 0.99 * t), 0.56]
    },
    true,
    false,
    side < 0,
  )
  // A recessed centre, raised peach-coloured lips and a contact shade.
  const profile = [
    [0, 1.016, paint.low],
    [0.48, 1.082, paint.low],
    [0.72, 1.23, 0xffefbb],
    [1, 1.093, paint.rim],
    [0.94, 0.79, paint.low],
  ]
  for (let i = 0; i < cups; i++) {
    const t = 0.186 + 0.66 * (1 - (1 - i / cups) ** 1.32)
    const { radius, place, belly } = frame(t)
    m.grid(
      8,
      profile.length - 1,
      (u, v) => {
        const [r, z, color] = profile[Math.round(v * (profile.length - 1))]
        const w = radius * r * 0.57
        return [place(belly, z, w * cos(u * TAU), w * sin(u * TAU)), color, 1, 0.38]
      },
      true,
      false,
      side < 0,
    )
  }
}

function tendrils(m: Sculpture, p: Paint, side: number, high: boolean) {
  if (high) {
    arm(
      m,
      side,
      p,
      [
        [1, -0.15, -0.87, 0.83],
        [2.2, 0.16, -0.58, 0.68],
        [3.29, 0.74, -0.4, 0.54],
        [3.98, 1.75, -0.32, 0.43],
        [4.08, 2.73, -0.23, 0.37],
        [3.64, 3.18, -0.1, 0.3],
        [3.12, 3.08, 0.08, 0.24],
        [2.94, 2.64, 0.25, 0.19],
        [3.19, 2.39, 0.4, 0.142],
        [3.43, 2.45, 0.46, 0.093],
        [3.48, 2.56, 0.44, 0],
      ],
      9,
    )
    return
  }
  arm(
    m,
    side,
    p,
    [
      [1.1, 0.12, -0.29, 0.67],
      [2.01, 0.33, 0.12, 0.62],
      [2.96, 0.15, 0.3, 0.48],
      [3.8, 0.19, 0.43, 0.34],
      [4.31, 0.54, 0.62, 0.24],
      [4.36, 0.98, 0.75, 0.17],
      [4.16, 1.09, 0.82, 0.11],
      [4.08, 1, 0.9, 0],
    ],
    6,
  )
  arm(
    m,
    side,
    p,
    [
      [1.3, 0.48, 0.38, 0.62],
      [2.04, 0.58, 0.93, 0.55],
      [2.45, 1.01, 1.28, 0.45],
      [2.48, 1.52, 1.4, 0.36],
      [2.27, 1.72, 1.5, 0.27],
      [2.01, 1.59, 1.6, 0.18],
      [1.98, 1.37, 1.65, 0.105],
      [2.02, 1.29, 1.68, 0],
    ],
    5,
  )
  arm(
    m,
    side,
    p,
    [
      [1.45, 0.38, 0.68, 0.67],
      [1.74, 0.2, 1.19, 0.6],
      [1.45, 0.24, 1.86, 0.53],
      [0.93, 0.55, 2.27, 0.44],
      [0.62, 0.42, 2.58, 0.33],
      [0.55, 0.15, 2.64, 0.27],
      [0.72, 0.05, 2.7, 0.18],
      [0.87, 0.12, 2.8, 0.095],
      [0.86, 0.21, 2.78, 0],
    ],
    4,
  )
}

function oval(
  m: Sculpture,
  center: XYZ,
  radius: XYZ,
  turn: number,
  color: number,
  shine = 0.4,
  sides = 14,
) {
  m.grid(sides, 6, (u, v) => {
    const [x, y, z] = sphere(u, v)
    const w = x * radius[0],
      h = y * radius[1]
    return [
      [
        center[0] + w * cos(turn) - h * sin(turn),
        center[1] + w * sin(turn) + h * cos(turn),
        center[2] + z * radius[2],
      ],
      color,
      1,
      shine,
    ]
  })
}

function mantle(m: Sculpture, p: Paint) {
  m.grid(36, 20, (u, v) => {
    const [nx, ny, nz] = sphere(u, v)
    const x = nx * (2.05 - 0.14 * ny),
      y = ny * 1.93,
      z = nz * (1.64 - 0.083 * ny)
    const nearEye = 1 - Math.min(1, Math.hypot((Math.abs(x) - 0.736) / 0.733, (y - 0.112) / 0.884))
    const nearMouth = 1 - Math.min(1, Math.hypot(x / 0.89, (y + 0.58) / 0.718))
    const attach = nz > 0 ? nearEye * 0.58 + nearMouth * 0.59 : 0
    const chin = Math.max(0, -ny - 0.31)
    const lid = Math.max(0, ny - 0.71)
    return [
      [x, y, z],
      blend(p.skin, p.low, 0.81 * chin + 1.48 * lid),
      1 - attach - chin * 0.58 - lid * 0.81,
      0.56,
    ]
  })
  for (const s of [-1, 1]) {
    oval(m, [1.19 * s, -0.416, 1.32], [0.326, 0.161, 0.127], -s * 0.13, p.cheek, 0.23)
    for (let i = 0; i < 3; i++) {
      const x = [1.43, 1.66, 1.56][i],
        y = [0.84, 0.58, 0.384][i]
      const z = 1.64 * Math.sqrt(1 - (x / (2.05 - y * 0.072)) ** 2 - (y / 1.93) ** 2) - 0.073
      const size = [0.149, 0.089, 0.068][i]
      m.ball([s * x, y, z], [size, size * 1.22, size], p.rim, 0.32, 10, 6)
    }
  }
}

function snout(m: Sculpture, p: Paint) {
  const rows = [
    [0.64, -0.29, p.low],
    [0.53, -0.01, p.low],
    [0.54, 0.18, p.lip],
    [0.6, 0.31, p.lip],
    [0.61, 0.387, p.lip],
    [0.574, 0.472, p.lip],
    [0.49, 0.523, p.lip],
    [0.406, 0.491, p.lip],
    [0.349, 0.416, p.lip],
    [0.337, 0.38, 0x8a172a],
    [0.322, 0.31, 0x340c30],
    [0, 0.28, 0x340b2e],
  ]
  m.grid(26, rows.length - 1, (u, v) => {
    const [r, z, c] = rows[Math.round(v * (rows.length - 1))]
    return [[cos(u * TAU) * r, sin(u * TAU) * r * 0.874, z], c, 0.68 + Math.min(0.32, v * 1.4), 0.65]
  })
  m.ball([0, -0.19, 0.322], [0.228, 0.115, 0.063], 0xff5c73, 0.15, 14, 7)
}

function face(m: Sculpture, world: number, hit: boolean) {
  const brow = world === 3 ? gold : ink
  for (const s of [-1, 1]) {
    const x = s * 0.768
    if (hit) {
      badge(
        m,
        0,
        (dx, dy, z) => [2.73 * s - dx, 2.42 - 0.33 * s + dy, 1.55 + z],
        0.449,
        0,
        0xffee22,
        0.12,
      )
      badge(m, 0, (dx, dy, z) => [3.33 * s - dx, 2.58 - 0.41 * s + dy, 1.61 + z], 0.21, 0, 0xffba04, 0.08)
    }
    if (world === 2 && s === 1) {
      // Captain's patch and leather strap.
      oval(m, [1.25, 0.588, 1.149], [0.99, 0.102, 0.118], 0.582, 0x36192d)
      m.ball([x, 0.11, 1.47], [0.635, 0.58, 0.323], 0x29203b, 0.4, 20, 10)
      badge(m, 0, (dx, dy, z) => [x - dx, 0.11 + dy, 1.8 + z], 0.301, 0, gold, 0.036)
      continue
    }
    if (hit) {
      for (const a of [-1, 1]) oval(m, [x, 0.115, 1.55], [0.476, 0.113, 0.11], a * 0.773, ink, 0.08)
    } else {
      m.ball([x, 0.093, 1.4], [0.669, 0.699, 0.326], 0x62143d, 0.17, 20, 10)
      m.ball([x, 0.121, 1.445], [0.612, 0.64, 0.337], 0xfffffa, 0.13, 20, 10)
      const pupil = x - s * 0.119
      m.grid(16, 10, (u, v) => {
        const [a, b, c] = sphere(u, v)
        return [
          [pupil + a * 0.331, 0.114 + b * 0.423, 1.746 + c * 0.156],
          blend(0x221022, world === 3 ? 0x9025e9 : 0xb53813, Math.max(0, -b - 0.17) * 1.3),
          1,
          0.22,
        ]
      })
      m.ball([pupil - 0.064, 0.263, 1.878], [0.107, 0.11, 0.042], 0xffffff, -1, 10, 6)
      m.ball([pupil + 0.105, 0.053, 1.897], [0.041, 0.044, 0.024], 0xffffff, -1, 8, 4)
      if (world === 1) {
        for (let i = 0; i < 2; i++)
          oval(
            m,
            [s * (1.32 - 0.117 * i), 0.51 + 0.175 * i, 1.38],
            [0.254, 0.06, 0.082],
            s * (0.41 + i * 0.44),
            ink,
            0.08,
          )
      }
    }
    const y = hit ? 0.83 : 0.627
    const slope = s * (hit ? -0.15 : 0.355)
    oval(m, [s * 0.692, y, hit ? 1.39 : 1.645], [0.698, 0.146, 0.157], slope, brow, 0.27, 16)
  }
}

/** Make a curved band from (radius, height, enamel colour) rows. */
function band(m: Sculpture, rows: number[][]) {
  m.grid(28, rows.length - 1, (u, v) => {
    const [r, h, c] = rows[Math.round(v * (rows.length - 1))]
    return [[sin(u * TAU) * r, h, cos(u * TAU) * r], c, 1, 0.57]
  })
}

function sailor(m: Sculpture) {
  const navy = 0x174797,
    white = 0xfffdef
  band(m, [
    [1.09, 1.29, navy],
    [1.22, 1.39, navy],
    [1.301, 1.412, navy],
    [1.335, 1.446, gold],
    [1.35, 1.482, gold],
    [1.327, 1.52, navy],
    [1.319, 1.762, navy],
    [1.348, 1.81, navy],
    [1.349, 1.83, white],
    [1.625, 2.128, white],
    [1.674, 2.296, white],
    [1.578, 2.48, white],
    [1.237, 2.61, white],
    [0.548, 2.683, white],
    [0, 2.706, white],
  ])
  m.ball([0, 1.96, 1.577], [0.528, 0.54, 0.175], gold, 0.79, 20, 11)
  m.ball([0, 1.96, 1.647], [0.445, 0.46, 0.16], navy, 0.5, 20, 11)
  // Raised anchor emblem.
  m.grid(
    16,
    6,
    (u, v) => {
      const r = 0.093 + 0.037 * cos(v * TAU)
      return [[r * cos(u * TAU), 2.18 + r * sin(u * TAU), 1.813 + 0.036 * sin(v * TAU)], gold, 1, 0.79]
    },
    true,
    true,
  )
  oval(m, [0, 1.938, 1.801], [0.214, 0.044, 0.046], PI / 2, gold)
  oval(m, [0, 2.016, 1.823], [0.2, 0.042, 0.044], 0, gold)
  for (const s of [-1, 1]) {
    oval(m, [s * 0.145, 1.786, 1.784], [0.188, 0.055, 0.068], 0.44 * s, gold)
    m.ball([s * 0.29, 1.865, 1.765], [0.073, 0.073, 0.064], gold, 0.68, 8, 6)
    oval(m, [s * 1.31, 1.391, -0.49], [0.89, 0.181, 0.104], s * 0.035, navy)
  }
}

function reef(m: Sculpture) {
  // Fan of pearlescent shell ridges behind two plumeria blossoms.
  const pearl = 0xfff3cc
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.33
    const r = 0.91 - 0.046 * Math.abs(i)
    oval(
      m,
      [sin(a) * r, 1.33 + cos(a) * r, 0.676],
      [0.356, r, 0.285],
      -a,
      i % 2 ? 0xffc668 : pearl,
      0.66,
      16,
    )
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = 1.22 + 0.188 * j
      oval(
        m,
        [s * x, 2.07 - 0.332 * j, 0.926],
        [0.208, 0.732, 0.167],
        -s * (0.26 + 0.418 * j),
        j % 2 ? 0x04b393 : 0x13e7bd,
        0.3,
      )
    }
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5 + s * 0.295
      oval(
        m,
        [s * 1.259 + sin(a) * 0.416, 1.55 + cos(a) * 0.416, 1.375],
        [0.289, 0.415, 0.198],
        -a,
        0xfffef6,
        0.46,
      )
    }
    m.ball([1.259 * s, 1.55, 1.597], [0.303, 0.297, 0.19], 0xffbb03, 0.69, 15, 9)
    for (let i = 1; i < 4; i++)
      m.ball([s * 0.235 * i, 1.206 + 0.039 * i, 1.236], [0.137, 0.13, 0.146], pearl, 0.8, 10, 6)
  }
  m.ball([0, 1.412, 1.288], [0.511, 0.514, 0.218], gold, 0.59, 18, 10)
  m.ball([0, 1.412, 1.357], [0.413, 0.409, 0.242], 0x16f1dd, 0.96, 18, 10)
  m.ball([-0.105, 1.566, 1.58], [0.085, 0.072, 0.03], 0xfffff0, -1, 8, 6)
}

function pirate(m: Sculpture) {
  const slate = 0x2b2242,
    scarf = 0xf42a43
  band(m, [
    [1.22, 1.084, 0x9a172e],
    [1.537, 1.133, scarf],
    [1.57, 1.25, scarf],
    [1.445, 1.52, scarf],
    [1.149, 1.674, scarf],
    [0, 1.693, scarf],
  ])
  // A wide upturned tricorn with a rolled golden piping.
  const rows = [
    [0, 1.436, 0, slate],
    [1.719, 1.415, 0, slate],
    [2.126, 1.5, 0, slate],
    [2.43, 2.456, 1, slate],
    [2.477, 2.528, 1, gold],
    [2.473, 2.628, 1, gold],
    [2.385, 2.639, 1, gold],
    [2.155, 2.357, 1, slate],
    [1.733, 2.023, 0, slate],
    [1.235, 2.378, 0, slate],
    [0.749, 2.55, 0, slate],
    [0, 2.598, 0, slate],
  ]
  m.grid(48, rows.length - 1, (u, v) => {
    const [r, h, crest, c] = rows[Math.round(v * (rows.length - 1))]
    const a = TAU * u
    return [[sin(a) * r, h + crest * (0.412 * cos(a * 4) - 0.153), cos(a) * r * 0.632], c, 1, 0.42]
  })
  oval(m, [1.838, 1.344, 0.322], [0.681, 0.202, 0.193], 0.293, scarf)
  oval(m, [1.8, 1.01, 0.25], [0.683, 0.194, 0.192], -0.437, scarf)
  m.ball([1.5, 1.233, 0.66], [0.365, 0.288, 0.22], scarf)
  m.ball([0, 2.255, 1.573], [0.413, 0.338, 0.154], cream, 0.3, 16, 10)
  for (const s of [-1, 1]) {
    m.ball([s * 0.173, 2.211, 1.716], [0.112, 0.103, 0.056], slate, 0.22, 10, 6)
    for (const k of [-1, 1]) {
      oval(m, [s * 0.436, 1.93 + 0.106 * k, 1.553], [0.295, 0.042, 0.056], s * k * 0.38, cream)
      m.ball([s * 0.692, 1.93 + 0.204 * k, 1.553], [0.091, 0.069, 0.068], cream, 0.45, 8, 6)
    }
  }
  for (const i of [-1, 0, 1]) m.ball([i * 0.143, 1.946, 1.59], [0.067, 0.104, 0.104], cream, 0.42, 8, 6)
}

function monarch(m: Sculpture) {
  const amber = 0xf5790d,
    ruby = 0xfc195a
  const rows = [
    [1.105, 1.265, 0, amber],
    [1.356, 1.369, 0, gold],
    [1.405, 1.421, 0, 0xffde5d],
    [1.405, 1.501, 0, 0xffda29],
    [1.324, 1.558, 0, amber],
    [1.366, 1.764, 0, gold],
    [1.43, 1.944, 0, gold],
    [1.609, 2.089, 0.77, gold],
    [1.675, 2.156, 0.791, 0xffff80],
    [1.557, 2.102, 0.791, amber],
    [1.235, 1.838, 0, 0xb33e15],
  ]
  m.grid(48, rows.length - 1, (u, v) => {
    const [r, h, peak, c] = rows[Math.round(v * (rows.length - 1))]
    const a = TAU * u
    return [[sin(a) * r, h + peak * ((1 + cos(a * 6)) / 2) ** 1.62, cos(a) * r], c, 1, 0.99]
  })
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    m.ball([sin(a) * 1.643, 2.938, cos(a) * 1.643], [0.17, 0.167, 0.17], 0xffea39, 1, 12, 8)
    if (i) m.ball([sin(a) * 1.47, 1.964, cos(a) * 1.47], [0.173, 0.233, 0.173], 0x00f5ed, 1, 12, 8)
  }
  m.ball([0, 1.975, 1.474], [0.415, 0.491, 0.185], amber, 0.68, 14, 9)
  m.ball([0, 1.988, 1.574], [0.329, 0.399, 0.182], ruby, 0.91, 16, 10)
  oval(m, [-0.079, 2.128, 1.736], [0.057, 0.114, 0.02], -0.39, 0xffefd0, -1, 8)
}

/** The four world guardians, facing +Z with the origin on the waterline.
 * As with the duck, this is one material shared by independently posed parts. */
export function makeKraken(variant: number) {
  const world = paints[variant] ? variant : 0
  const p = paints[world]
  const root = new Group()
  const head = new Group()
  root.add(head)
  const toy = toyMaterial()
  const parts: Mesh[] = []
  function part(parent: Group, sculpt: (m: Sculpture) => void) {
    const m = new Sculpture()
    sculpt(m)
    const piece = new Mesh(m.geometry(), toy)
    parts.push(piece)
    parent.add(piece)
    return piece
  }
  part(head, (m) => mantle(m, p))
  const gaze = part(head, (m) => face(m, world, false))
  const squint = part(head, (m) => face(m, world, true))
  const hat = part(head, [sailor, reef, pirate, monarch][world])
  const mouth = part(head, (m) => snout(m, p))
  const arms = [-1, 1].map((side) => {
    const tall = part(root, (m) => tendrils(m, p, side, true))
    const low = part(root, (m) => {
      tendrils(m, p, side, false)
      if (side > 0) m.ball([0, 0.2, 0], [1.55, 0.75, 1.22], p.low, 0.14, 16, 8)
    })
    tall.geometry.translate(-1.55 * side, -0.21, 0)
    low.geometry.translate(-1.4 * side, -0.13, 0)
    return { side, tall, low }
  })

  /** Age is in seconds. Hurt decays from 1 to 0 after a strike. As anger grows
   * from 0 to 1, the outer arms rise out of the water and the snout flares. */
  function animate(age: number, hurt: number, anger = 0) {
    const t = age * 3.6
    const swing = cos(t)
    const beat = sin(t * 2 + 0.45)
    const blink = world === 2 ? 0 : Math.max(0, 1 - Math.abs(((age + 0.72) % 3.49) - 0.13) / 0.121)
    head.position.set(0.116 * swing, 1.9 + 0.071 * beat + 0.131 * hurt, -0.35 * hurt)
    head.rotation.set(-0.096 - 0.178 * hurt + 0.036 * sin(t), 0.104 * swing, 0.091 * swing + 0.172 * hurt)
    const squash = 0.024 * beat - 0.153 * hurt
    head.scale.set(1 - 0.53 * squash, 1 + squash, 1)
    hat.position.y = 0.044 * (1 + sin(t * 2 - 0.512)) + 0.238 * hurt
    hat.rotation.z = -0.089 + 0.095 * cos(t - 0.66) - hurt * 0.19
    gaze.scale.y = 1 - 0.819 * blink
    gaze.visible = hurt < 0.255
    squint.visible = !gaze.visible
    mouth.position.set(0, -0.594, 1.475)
    const shout = 0.083 * sin(t * 1.2) + 0.142 * anger
    mouth.scale.set(1 + shout + 0.195 * hurt, 1 + shout - 0.25 * hurt, 1 + shout)
    for (const { side, tall, low } of arms) {
      tall.position.set(1.55 * side, 0.21 + 0.13 * side * swing, 0)
      tall.scale.y = 1 + anger * (0.157 + 0.054 * beat)
      tall.rotation.z = swing * (0.124 + 0.036 * anger) + side * (0.179 * hurt + 0.033 * anger)
      tall.rotation.y = 0.183 * sin(t - 0.48) * side
      low.position.set(1.4 * side, 0.13 - 0.068 * side * swing, 0)
      low.rotation.x = -0.044 * beat - 0.058 * side * swing
      low.rotation.z = 0.045 * cos(t + 0.51)
    }
  }
  function dispose() {
    root.removeFromParent()
    for (const piece of parts) piece.geometry.dispose()
    toy.dispose()
  }
  animate(0, 0)
  return { root, animate, dispose }
}
