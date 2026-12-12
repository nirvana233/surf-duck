import { loadImage } from '../files'
import { LEVEL_NAMES } from '../game/course'
import type { Run } from '../game/run'

type Ctx = CanvasRenderingContext2D
function rounded(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.fillStyle = fill
  c.fill()
}
function label(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string | CanvasGradient,
  max = 640,
  outline = '',
  width = 6,
) {
  c.font = `900 ${size}px Lilita, Wave, "PingFang SC", "Microsoft YaHei", sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  if (outline) {
    c.lineWidth = width
    c.strokeStyle = outline
    c.strokeText(text, x, y, max)
  }
  c.fillStyle = color
  c.fillText(text, x, y, max)
}
function star(c: Ctx, x: number, y: number, size: number, angle: number, on: boolean) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? size * 0.54 : size
    c.lineTo(Math.sin(a) * r, -Math.cos(a) * r)
  }
  c.closePath()
  c.lineJoin = 'round'
  c.lineWidth = 8
  c.strokeStyle = on ? '#ff9600' : '#a3c9de'
  c.stroke()
  const gold = c.createLinearGradient(0, -size, 0, size)
  gold.addColorStop(0, '#fff979')
  gold.addColorStop(1, '#ffbf00')
  c.fillStyle = on ? gold : '#cce4f0'
  c.fill()
  c.restore()
}

// Only the result sheet loads the QR encoder. A missing or very long URL
// leaves the card usable as a local score picture.
async function makeCode(url: string) {
  if (!url || url.length > 380) return null
  try {
    const { default: encoder } = await import('qrcode-generator')
    const qr = encoder(0, 'M')
    qr.addData(url)
    qr.make()
    return qr
  } catch {
    return null
  }
}

export async function makePoster(run: Run, url: string) {
  const [bay, title, duck, coin, qr] = await Promise.all([
    loadImage('bay-tall'),
    loadImage('title'),
    loadImage('surfer'),
    loadImage('coin'),
    makeCode(url),
    document.fonts.ready,
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 1080
  const c = canvas.getContext('2d', { alpha: false })!
  c.imageSmoothingQuality = 'high'
  c.drawImage(bay, 0, 0, 720, 1120)
  c.save()
  c.translate(360, 118)
  c.rotate(-0.05)
  c.shadowColor = '#005aa868'
  c.shadowBlur = 15
  c.shadowOffsetY = 11
  c.drawImage(title, -256, -85, 512, 170)
  c.restore()
  c.drawImage(duck, 40, 203, 674, 449)
  const { race } = run.course
  const headline =
    race.mode === 'endless'
      ? `无尽冲浪　第 ${run.wave} 浪`
      : race.mode === 'daily'
        ? `${Number(race.day.slice(4, 6))} 月 ${Number(race.day.slice(6))} 日　每日挑战`
        : `第 ${race.level} 关　${LEVEL_NAMES[race.level - 1]}`
  const gradient = c.createLinearGradient(0, 635, 0, 1020)
  gradient.addColorStop(0, '#d6f6ff')
  gradient.addColorStop(0.54, '#fff')
  gradient.addColorStop(1, '#f6feff')
  c.save()
  c.shadowColor = '#00457f82'
  c.shadowBlur = 22
  c.shadowOffsetY = 16
  rounded(c, 38, 626, 644, 407, 58, '#078ee6')
  c.restore()
  rounded(c, 38, 620, 644, 402, 58, '#fff')
  rounded(c, 46, 628, 628, 386, 50, gradient)
  const band = c.createLinearGradient(0, 583, 0, 681)
  band.addColorStop(0, '#4fe5ff')
  band.addColorStop(0.53, '#08b4ff')
  band.addColorStop(1, '#0873f9')
  rounded(c, 125, 591, 470, 91, 48, '#0059bb')
  rounded(c, 125, 584, 470, 90, 48, 'white')
  rounded(c, 131, 590, 458, 78, 41, band)
  label(c, headline, 360, 632, 35, 'white', 415, '#0861ba', 9)
  const x = qr ? 242 : 360
  if (run.stars) {
    for (let i = 0; i < 3; i++)
      star(
        c,
        x + (i - 1) * 90,
        i === 1 ? 739 : 752,
        i === 1 ? 42 : 34,
        (i - 1) * 0.23,
        i === 0 || (i === 1 ? !run.hits : run.goalMet),
      )
  } else {
    const distance = race.mode === 'endless' ? run.metres + ' 米' : Math.floor(run.progress * 100) + '%'
    label(
      c,
      run.bossEscaped ? '差 ' + run.bossHealth + ' 次反击' : '冲过 ' + distance,
      x,
      746,
      46,
      '#097bcf',
      330,
    )
  }
  const numGradient = c.createLinearGradient(0, 790, 0, 921)
  numGradient.addColorStop(0, '#089fef')
  numGradient.addColorStop(1, '#0054cc')
  label(c, String(run.score), x, 860, 140, numGradient, qr ? 324 : 515, '#eefaff', 9)
  const stats = run.coins + ' 枚　 ·　 ' + run.maxChain + ' 连击'
  c.font = '900 30px Lilita, Wave, sans-serif'
  const left = Math.min(145, c.measureText(stats).width / 2)
  c.drawImage(coin, x - left - 24, 934, 46, 46)
  label(c, stats, x + 25, 959, 30, '#0a507d', 294)
  if (qr) {
    const count = qr.getModuleCount()
    const unit = Math.floor(222 / (count + 8))
    const offsetX = Math.round(540 - count * unit * 0.5)
    const offsetY = Math.round(819 - count * unit * 0.5)
    rounded(c, 428, 707, 224, 224, 20, '#fff')
    c.fillStyle = '#002c5b'
    for (let i = 0; i < count; i++)
      for (let j = 0; j < count; j++) {
        if (qr.isDark(i, j)) c.fillRect(offsetX + j * unit, offsetY + i * unit, unit, unit)
      }
    label(c, '扫码挑战我', 540, 959, 29, '#076aac', 206)
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode score card'))), 'image/png')
  })
  return { file: new File([blob], `冲浪鸭-${run.score}分.png`, { type: blob.type }), hasCode: !!qr }
}
