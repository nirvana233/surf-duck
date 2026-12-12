import { clamp, randomSource, type Item } from '../game/course'
import { tentacleRise } from '../game/hazards'
import type { Run } from '../game/run'
import type { View } from './view'

// The same transparent decals are used for world-space planes and the
// fallback renderer. Their dimensions below are metres along the water.
const tau = 2 * Math.PI
export const marks = [
  'pool',
  'swirl',
  'danger',
  'surf',
  'twins',
  'turn',
  'turbo',
  'spark',
  'halo',
  'foam',
] as const
type Mark = (typeof marks)[number]
const cache = new Map<Mark, HTMLCanvasElement>()
export function decal(name: Mark) {
  if (cache.has(name)) return cache.get(name)!
  const canvas = document.createElement('canvas')
  const wave = name === 'surf' || name === 'twins'
  canvas.width = wave ? 1024 : 256
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.translate(canvas.width / 2, 128)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const dot = (x: number, y: number, r: number, color: string | CanvasGradient) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fill()
  }
  const rim = (r: number, w: number, color: string, from = 0, to = tau) => {
    c.beginPath()
    c.arc(0, 0, r, from, to)
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke()
  }
  const grad = (colors: string[]) => {
    const a = c.createRadialGradient(0, 0, 0, 0, 0, 125)
    colors.forEach((s, i) => a.addColorStop(i / (colors.length - 1), s))
    return a
  }
  const rng = randomSource(124)
  switch (name) {
    case 'pool':
      dot(0, 0, 126, grad(['#f82451ed', '#e80934ed', '#fb211589', '#ff230000']))
      rim(106, 15, '#ff1635')
      rim(100, 7, '#fff3c1')
      for (let i = 0; i < 8; i++) rim(84, 11, '#ff153a', (i * tau) / 8, (i * tau) / 8 + 0.53)
      rim(71, 3, '#ffbe97')
      break
    case 'swirl':
      dot(0, 0, 125, grad(['#170440', '#2c085f', '#6506a2', '#bf20ff', '#ab51ff', '#e8afff00']))
      for (let i = 0; i < 6; i++) {
        const a = (i * tau) / 6
        c.rotate(tau / 6)
        c.beginPath()
        c.moveTo(18, 0)
        c.bezierCurveTo(20, -31, 80, -70, 109, 21)
        c.bezierCurveTo(68, -29, 46, -11, 18, 0)
        c.fillStyle = i % 2 === 0 ? '#f1b2ff' : '#b58afe'
        c.fill()
        rim(108, 5, '#f9dfff', 0.26, 0.89)
        dot(77, 12, 5, '#f5bfff')
        dot(92, 19, 2.8, '#fff')
        rim(53, 3, '#ef84ff', a, a + 0.48)
      }
      dot(0, 0, 27, grad(['#25034c', '#4a0775']))
      break
    case 'danger':
      c.beginPath()
      c.moveTo(0, -97)
      c.lineTo(-100, 79)
      c.lineTo(100, 79)
      c.closePath()
      c.fillStyle = '#ff2835'
      c.fill()
      c.strokeStyle = '#d00937'
      c.lineWidth = 27
      c.stroke()
      c.strokeStyle = '#ffffde'
      c.lineWidth = 14
      c.stroke()
      c.strokeStyle = '#fff'
      c.lineWidth = 23
      c.beginPath()
      c.moveTo(0, -30)
      c.lineTo(0, 11)
      c.stroke()
      dot(0, 46, 13, '#fff')
      break
    case 'twins':
    case 'surf': {
      const body = c.createLinearGradient(0, -64, 0, 100)
      body.addColorStop(0, '#e5feff')
      body.addColorStop(0.2, '#17fff7')
      body.addColorStop(0.54, '#00c4ff')
      body.addColorStop(0.85, '#0069e3')
      body.addColorStop(1, '#00a8f777')
      c.beginPath()
      c.moveTo(-492, 108)
      for (let i = -490; i < 495; i += 7)
        c.lineTo(i, -18 + 13 * Math.sin(i * 0.024) + 7 * Math.cos(i * 0.053))
      c.lineTo(495, 108)
      c.closePath()
      c.fillStyle = body
      c.fill()
      for (let layer = 0; layer < 3; layer++)
        for (let i = -472; i < 484; i += 13 + rng() * 12) {
          const y = 13 * Math.sin(i * 0.024) + 7 * Math.cos(i * 0.053) - 23
          const size = 14 + rng() * 22
          dot(i, y + 11 - layer * 10, size, ['#0075db', '#59ecff', '#faffff'][layer])
          if (layer === 2) {
            dot(i + rng() * 18, y - size - rng() * 38, 3 + rng() * 6, '#eaffff')
            dot(i + 5, y + 38 + rng() * 38, 3 + rng() * 7, '#fff9')
          }
        }
      for (const x of [-320, 0, 320]) {
        c.beginPath()
        for (const y of name === 'twins' ? [-21, 24] : [0]) {
          c.moveTo(x - 54, y + 32)
          c.lineTo(x, y - 11)
          c.lineTo(x + 54, y + 32)
        }
        for (const [color, w] of [
          ['#005095', 43],
          [name === 'twins' ? '#ff4d19' : '#ff9618', 31],
          [name === 'twins' ? '#ffda2c' : '#fff741', 21],
        ] as const) {
          c.strokeStyle = color
          c.lineWidth = w
          c.stroke()
        }
      }
      break
    }
    case 'turn': {
      const arrow = c.createLinearGradient(0, -94, 0, 95)
      arrow.addColorStop(0, '#fffdaa')
      arrow.addColorStop(0.45, '#ffec2b')
      arrow.addColorStop(0.5, '#ffbf00')
      arrow.addColorStop(1, '#ff8c09')
      c.beginPath()
      c.moveTo(0, -104)
      c.lineTo(92, -2)
      c.lineTo(38, -2)
      c.lineTo(38, 88)
      c.lineTo(-38, 88)
      c.lineTo(-38, -2)
      c.lineTo(-92, -2)
      c.closePath()
      c.lineWidth = 38
      c.strokeStyle = '#083979'
      c.stroke()
      c.lineWidth = 22
      c.strokeStyle = '#fffbea'
      c.stroke()
      c.fillStyle = arrow
      c.fill()
      break
    }
    case 'turbo':
      c.beginPath()
      c.moveTo(-104, 60)
      c.lineTo(0, -70)
      c.lineTo(104, 60)
      c.strokeStyle = '#ffae1cd1'
      c.lineWidth = 49
      c.stroke()
      c.strokeStyle = '#fff684e0'
      c.lineWidth = 31
      c.stroke()
      c.strokeStyle = '#fff'
      c.lineWidth = 14
      c.stroke()
      break
    case 'spark':
      dot(0, 0, 126, grad(['#fff', '#ffed32ee', '#ffbe00aa', '#ffb00000']))
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10,
          r = i % 2 ? 35 : 80
        c.lineTo(Math.sin(a) * r, -Math.cos(a) * r)
      }
      c.closePath()
      c.lineWidth = 17
      c.strokeStyle = '#ff8d00'
      c.stroke()
      c.lineWidth = 8
      c.strokeStyle = '#ffffdf'
      c.stroke()
      c.fillStyle = '#ffed24'
      c.fill()
      break
    case 'halo':
      dot(0, 0, 126, grad(['#ffe894dd', '#ffdf4abe', '#ffda3e42', '#ff920000']))
      rim(87, 6, '#ffff70')
      rim(93, 2, '#ffed2c')
      break
    case 'foam':
      rim(104, 8, '#cafeffce')
      for (let i = 0; i < 78; i++) {
        const a = rng() * tau,
          r = 87 + rng() * 31
        dot(r * Math.cos(a), r * Math.sin(a), 3 + rng() * 7, '#ffffffb0')
      }
      break
  }
  cache.set(name, canvas)
  return canvas
}
export type Stamp = (
  name: Mark,
  x: number,
  y: number,
  d: number,
  w: number,
  h: number,
  flat: boolean,
  rotation: number,
) => void

export function itemMarks(it: Item, r: Run, x: number, d: number, draw: Stamp) {
  const a = r.age
  switch (it.kind) {
    case 'ramp':
      if (it.turn) {
        const drift = r.flying ? 0 : 0.08 * Math.sin(a * 7)
        draw(
          'turn',
          x + it.turn * (0.94 + drift),
          1.12,
          d + 0.27,
          1.29,
          1.29,
          false,
          it.turn * Math.PI * 0.5,
        )
      }
      break
    case 'vortex':
      draw('swirl', x, 0.09, d, 3.55, 4, true, a * -3.4)
      break
    case 'tentacle': {
      const s = tentacleRise(d, r.course.speed)
      if (d / r.course.speed > 2.58) break
      const w = 3.37 + 0.26 * Math.sin(a * 11)
      draw('pool', x, 0.076, d, w, w * 1.14, true, a * 1.85)
      if (s < 0.2) draw('danger', x, 1.14 + 0.14 * Math.sin(a * 10), d, 1.56, 1.56, false, 0)
      break
    }
    case 'breaker':
      draw(it.crest ? 'twins' : 'surf', 0, 0.83, d, 9.4, 2.35 + 0.15 * Math.sin(6 * a), false, 0)
      break
    case 'booster':
      draw('halo', x, 0.04, d, 5.54, 5.54, true, 0)
      break
    case 'chest':
      draw('halo', x, 0.05, d, 3.2, 3.2, true, 0)
      break
  }
}
export function waterMarks(r: Run, draw: Stamp) {
  if (r.giant) draw('halo', r.x, 0.04, 0, 5.55, 6, true, 0)
  const spans = r.course.stage?.rush
  if (!spans) return
  for (const [a, b] of spans) {
    const lo = r.course.speed * a - r.distance,
      hi = r.course.speed * b - r.distance
    if (lo > 45 || hi < -4) continue
    for (let d = lo + Math.max(0, Math.ceil((-4 - lo) / 4.45)) * 4.45; d < Math.min(hi, 45); d += 4.45) {
      for (const sign of [-1, 1]) draw('turbo', 3.42 * sign, 0.045, d, 1.54, 3.05, true, 0)
    }
  }
}

// Keep the boss on the horizon as the course bends. Only the arms in the
// telegraphed lanes hurt the player. Rings send a star arcing towards its face.
export function bossPose(r: Run, v: View) {
  if (!r.course.stage?.health) return
  const elapsed = r.age - r.lastStrike
  const sink = r.bossHealth ? 0 : clamp((elapsed - 0.82) / 0.79, 0, 1)
  if (sink === 1) return
  const bob = v.reduced ? 0 : Math.sin(r.age * 2.14)
  const hurt = elapsed < 0.225 ? 0 : clamp(1 - (elapsed - 0.225) / 0.75, 0, 1)
  const d = 27.4 + bob * 0.86 + 2.6 * hurt
  const x = (v.x - v.road(d)) * 0.72 + Math.sin(r.age * 1.23) * 0.83
  const y = 0.03 + 0.084 * bob
  const size = 1.23 * (1 - sink * 0.86) * (1 + 0.09 * hurt)
  return { x, y, d, size, hurt, elapsed, sink }
}
export function volley(r: Run, v: View, b: NonNullable<ReturnType<typeof bossPose>>, draw: Stamp) {
  if (b.elapsed > 0.65 || v.reduced) return
  const endX = b.x + v.road(b.d)
  for (let i = 0; i < 4; i++) {
    const u = (b.elapsed - 0.035 * i) / 0.253
    if (u < 0 || u >= 1) continue
    const d = b.d * u
    const x = r.strikeX + (endX - r.strikeX) * u - v.road(d)
    const y = 3.36 - 0.63 * u + 5.97 * u * (1 - u)
    const a = (1.38 + u * 1.66) * (1 - 0.23 * i)
    draw('spark', x, y, d, a, a, false, u * 2.3)
  }
  const k = (b.elapsed - 0.221) / 0.4
  if (k > 0 && k < 1)
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8,
        s = (1 - k) * 1.77
      draw(
        'spark',
        b.x + Math.sin(a) * (1.65 + k * 4.93),
        2.7 + Math.cos(a) * (1.45 + k * 2.85),
        b.d - 2.23,
        s,
        s,
        false,
        a + k,
      )
    }
}
