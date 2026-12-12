import { randomSource } from '../game/course'

export const palettes = [
  {
    zenith: '#128bf7',
    low: '#66dfff',
    haze: '#c5faff',
    foam: '#fff',
    sea: '#078fdd',
    lane: '#07dfdf',
    deep: '#018ee6',
    sand: '#65ffd2',
    rail: '#ffa812',
    cloud: '#fffefa',
  },
  {
    zenith: '#1272f1',
    low: '#5eeaff',
    haze: '#c2fff0',
    foam: '#fffbf4',
    sea: '#057bd0',
    lane: '#05ead1',
    deep: '#008ce2',
    sand: '#99ffce',
    rail: '#ff7259',
    cloud: '#fffefa',
  },
  {
    zenith: '#9765ed',
    low: '#ff9892',
    haze: '#ffdfb0',
    foam: '#fffbef',
    sea: '#7054bd',
    lane: '#23c7f4',
    deep: '#455bfa',
    sand: '#ffdc99',
    rail: '#ff8820',
    cloud: '#ffdab2',
  },
  {
    zenith: '#160e78',
    low: '#675ceb',
    haze: '#e8bbff',
    foam: '#d4fdff',
    sea: '#21328d',
    lane: '#0ba4e8',
    deep: '#2851db',
    sand: '#24ffec',
    rail: '#c193ff',
    cloud: '#d0b9ff',
  },
]
export function skyCanvas(world: number, aspect: number, horizon: number) {
  const c = document.createElement('canvas')
  const h = 512,
    w = Math.ceil(aspect * h)
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const rng = randomSource(275375)
  const pal = palettes[world]
  const hi = h * horizon
  const grad = ctx.createLinearGradient(0, 0, 0, hi + 20)
  grad.addColorStop(0, pal.zenith)
  grad.addColorStop(0.67, pal.low)
  grad.addColorStop(1, pal.haze)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  if (world >= 2) {
    const x = 0.78 * w,
      y = hi * 0.57,
      r = hi * 0.196
    const sun = ctx.createRadialGradient(x, y, 0.1, x, y, r * 2.8)
    const disc = world === 2 ? '#fffed2' : '#e9f6ff'
    sun.addColorStop(0, disc)
    sun.addColorStop(0.35, disc)
    sun.addColorStop(0.36, disc + '8a')
    sun.addColorStop(1, disc + '00')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, w, h)
    if (world === 3) {
      for (let i = 0; i < Math.floor(w / 2); i++) {
        ctx.beginPath()
        ctx.fillStyle = 'rgba(255,255,255,' + (0.28 + 0.72 * rng()) + ')'
        ctx.arc(rng() * w, rng() * hi, rng() ** 2 + 0.18, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  // Distant cloud banks: layer several softly shaded lobes and fade the base.
  function cloud(x: number, y: number, r: number, alpha: number) {
    ctx.save()
    ctx.globalAlpha = alpha
    for (let i = 0; i < 9; ++i) {
      const dx = (i / 8 - 0.5) * 3.9
      const width = r * (0.56 + rng() * 0.31)
      const height = r * (0.99 - Math.abs(dx) * 0.325) * (0.72 + rng() * 0.49)
      const fill = ctx.createLinearGradient(0, y - height, 0, y + 7)
      fill.addColorStop(0, pal.cloud)
      fill.addColorStop(0.5, pal.cloud + 'fc')
      fill.addColorStop(1, pal.haze)
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.ellipse(x + dx * r, y, width, height, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  for (let i = 0; i < 10 * aspect + 2; i++)
    cloud(w * rng(), hi * (0.89 + rng() * 0.12), 9 + rng() * 14, 0.4)
  cloud(w * 0.11, hi * 0.93, hi * 0.43, 0.93)
  cloud(w * 0.82, hi * 0.98, hi * 0.32, 0.77)
  cloud(w * 0.97, hi * 0.97, hi * 0.52, 0.89)
  const fade = ctx.createLinearGradient(0, hi * 0.77, 0, hi * 1.07)
  fade.addColorStop(0, pal.haze + '00')
  fade.addColorStop(1, pal.haze)
  ctx.fillStyle = fade
  ctx.fillRect(0, hi * 0.77, w, hi)
  return c
}
