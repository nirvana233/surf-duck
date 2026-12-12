import { HALF_WIDTH, randomSource } from '../game/course'
import { palettes } from './sky'
import type { View } from './view'

/** A tile of irregular caustic cells. Perspective-correct horizontal slices
 * supply the low-power renderer with moving water without any per-pixel loop. */
function causticTile() {
  const N = 384,
    m = 8
  const tile = document.createElement('canvas')
  tile.width = tile.height = N
  const ctx = tile.getContext('2d')!
  const rng = randomSource(77342)
  const pts = Array.from({ length: m * m }, () => [rng() * 0.88 + 0.06, rng() * 0.88 + 0.06])
  const pixels = ctx.createImageData(N, N)
  for (let i = 0; i < N * N; i++) {
    const u = (i % N) / N,
      v = Math.floor(i / N) / N
    const x = u * m + Math.sin(v * Math.PI * 6) * 0.17 + Math.sin((v + u) * Math.PI * 10) * 0.05
    const y = v * m + Math.cos(u * Math.PI * 6) * 0.19 + Math.sin((u - v) * Math.PI * 6) * 0.1
    let a = 4,
      b = 4
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
      for (let k = Math.floor(x) - 1; k <= Math.floor(x) + 1; k++) {
        const p = pts[((k + m) % m) + ((j + m) % m) * m]
        const r = (x - p[0] - k) ** 2 + (y - p[1] - j) ** 2
        if (r < a) {
          b = a
          a = r
        } else if (r < b) b = r
      }
    const edge = Math.sqrt(b) - Math.sqrt(a)
    pixels.data[i * 4] = 176 + 76 * Math.exp(-edge * 22)
    pixels.data[i * 4 + 1] = 255
    pixels.data[i * 4 + 2] = 255
    pixels.data[i * 4 + 3] =
      (0.35 + Math.min(a, 0.5) * 1.25) *
      (0.78 + 0.18 * Math.sin(u * Math.PI * 6)) *
      (161 * Math.exp(-edge * 31) + 97 * Math.exp(-edge * 5))
  }
  ctx.putImageData(pixels, 0, 0)
  const image = document.createElement('canvas')
  image.width = N * 6
  image.height = N * 2
  const painter = image.getContext('2d')!
  for (let y = 0; y < 2; y++) for (let x = 0; x < 6; x++) painter.drawImage(tile, x * N, y * N)
  return image
}
type Edge = { x: number; y: number; s: number; d: number; part: number }
const step = 2.2
export class Lagoon {
  private texture = causticTile()
  private caustics(ctx: CanvasRenderingContext2D, view: View, t: number) {
    const { w, h, x, y, sy, cy, f, z, distance } = view
    const top = view.point(0, 0, 43).y
    const dy = Math.max(3, Math.round(h / 177))
    // Invert the perspective projection for each slice of the water.
    const g = y * h * f
    const den = h * f * sy
    const py = h * 0.5
    const tile = this.texture.width / 6
    let depth = g / (den + (top - py) * cy)
    for (let row = Math.ceil(top); row < h + 16; row += dy) {
      const next = g / (den + (row + dy - py) * cy)
      const bottom = (next - y * sy) / cy - z
      const texels = tile / 12.6
      const scale = (h * f) / next
      const sw = Math.min(this.texture.width * 0.8, ((w + 40) * texels) / scale)
      const span = Math.max(0.1, ((depth - next) * texels) / cy)
      const sx = tile * 3 + (x + Math.sin(t * 0.7 + bottom * 0.55) * 0.085) * texels - sw * 0.5
      const srcY = (((-(distance + bottom + t * 0.49) * texels - span) % tile) + tile) % tile
      ctx.globalAlpha = Math.min(0.87, ((row - top) * 8) / h)
      ctx.drawImage(this.texture, sx, srcY, sw, Math.min(tile, span + 1), -20, row, w + 40, dy + 0.48)
      depth = next
    }
    ctx.globalAlpha = 1
  }
  private pipe(ctx: CanvasRenderingContext2D, edge: Edge[], rail: string, width: number) {
    ctx.lineJoin = 'round'
    // Foam at the base and a thin contact shadow.
    for (let i = 0; i < edge.length - 1; i++) {
      const { x, y, s } = edge[i],
        b = edge[i + 1]
      if ((x < -s && b.x < -b.s) || (x > width + s && b.x > width + b.s)) continue
      ctx.strokeStyle = '#d4fcffbc'
      ctx.lineWidth = (s + b.s) * 0.367
      ctx.beginPath()
      ctx.moveTo(x, y + 0.165 * s)
      ctx.lineTo(b.x, b.y + 0.165 * b.s)
      ctx.stroke()
    }
    for (let i = 0; i < edge.length - 1; i++) {
      const a = edge[i],
        b = edge[i + 1]
      const { x, y, s, d } = a
      if ((x < -s && b.x < -b.s) || (x > width + s && b.x > width + b.s)) continue
      const colored = a.part % 2 !== 0
      const diff = Math.hypot(b.x - x, b.y - y)
      if (!diff) continue
      const rx = (b.y - y) / diff,
        ry = (x - b.x) / diff
      const r = 0.294 * s,
        rb = 0.294 * b.s
      const grad = ctx.createLinearGradient(x - r * rx, y - r * ry, x + r * rx, y + r * ry)
      grad.addColorStop(0, colored ? '#af4d05' : '#5ea5bf')
      grad.addColorStop(0.3, colored ? rail : '#f4ffff')
      grad.addColorStop(0.58, colored ? rail : '#ffffff')
      grad.addColorStop(0.76, colored ? '#fffac4' : '#ffffff')
      grad.addColorStop(1, colored ? rail : '#a2daec')
      ctx.globalAlpha = Math.max(0.12, Math.min(1, (94 - d) / 62))
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(x - r * rx, y - r * ry)
      ctx.lineTo(b.x - rb * rx, b.y - rb * ry)
      ctx.quadraticCurveTo(b.x - 0.066 * b.s * ry, b.y + 0.066 * b.s * rx, b.x + rb * rx, b.y + rb * ry)
      ctx.lineTo(x + r * rx, y + r * ry)
      ctx.quadraticCurveTo(x + 0.097 * s * ry, y - 0.097 * s * rx, x - r * rx, y - r * ry)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  draw(ctx: CanvasRenderingContext2D, v: View, time: number, world: number) {
    const pal = palettes[world]
    const { w, h, distance } = v
    const start = Math.floor(distance / step)
    const top = v.point(0, 0, 117).y
    const sky = ctx.createLinearGradient(0, top, 0, h)
    sky.addColorStop(0, pal.haze)
    sky.addColorStop(0.21, pal.sea)
    sky.addColorStop(1, pal.deep)
    ctx.fillStyle = sky
    ctx.fillRect(-22, top - 0.5, w + 44, h - top + 24)
    const a: Edge[] = [],
      b: Edge[] = []
    for (let k = start + 45; k > start - 10; k--) {
      const d = k * step - distance
      const p = v.point(-HALF_WIDTH, 0.132, d)
      a.push({ ...p, d, part: k })
      b.push({ x: p.x + HALF_WIDTH * 2 * p.s, y: p.y, s: p.s, d, part: k })
      if (p.y > h + 68) break
    }
    const current = ctx.createLinearGradient(0, top, 0, h)
    current.addColorStop(0, pal.haze)
    current.addColorStop(0.18, pal.deep)
    current.addColorStop(0.83, pal.lane)
    current.addColorStop(1, pal.lane)
    ctx.fillStyle = current
    ctx.beginPath()
    for (const p of a) ctx.lineTo(p.x, p.y)
    for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i].x, b[i].y)
    ctx.fill()
    this.caustics(ctx, v, time)
    this.pipe(ctx, a, pal.rail, w)
    this.pipe(ctx, b, pal.rail, w)
  }
}
