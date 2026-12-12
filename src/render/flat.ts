import { loadImage } from '../files'
import { clamp, itemX, type Item } from '../game/course'
import type { Run } from '../game/run'
import { type Decor, planDecor, sceneryDistance, sceneKinds } from './decor'
import { Lagoon } from './lagoon'
import { skyCanvas } from './sky'
import { View, type Renderer } from './view'
import { itemMarks, waterMarks, bossPose, volley, decal, type Stamp } from './signals'
import { rodAngle, rodHalf, tentacleRise } from '../game/hazards'
import { Splash } from './splash'

type Particle = {
  x: number
  y: number
  d: number
  vx: number
  vy: number
  ttl: number
  life: number
  size: number
  color: string
  star: boolean
}
type Ctx = CanvasRenderingContext2D
const spray = ['#fff', '#b3fdff', '#fffdf9', '#82f8ff']
const spark = ['#ffce08', '#fff47d', '#ffffff', '#fff379']
const paper = ['#ff8517', '#08f1f2', '#f02f63', '#ffee36', '#9af532']
function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}
function shade(ctx: Ctx, x: number, y: number, s: number, width: number, depth: number) {
  ellipse(ctx, x, y, s * width, s * depth, '#00629844')
  ellipse(ctx, x, y, s * width * 0.77, s * depth * 0.81, '#00407228')
}

/** Canvas renderer for non-WebGL browsers and software GPUs. It reprojects
 * the actual 3D cast and scenery from pre-baked atlases, sharing all physics. */
export class FlatRace implements Renderer {
  readonly view = new View()
  private ctx: Ctx
  private lagoon = new Lagoon()
  private sky?: HTMLCanvasElement
  private scale = 1
  private frameTime = 0
  private samples = 0
  private atlas!: HTMLImageElement
  private toys!: HTMLImageElement
  private boss?: HTMLImageElement
  private landscape!: HTMLImageElement
  private duck!: HTMLImageElement
  private skin = -1
  private world = -1
  private arrangements: Decor[] = []
  private drops: Particle[] = []
  private path: number[] = []
  private pathStart = 0
  private rate = 0
  private smash = new Splash()

  constructor(readonly element: HTMLCanvasElement) {
    this.ctx = element.getContext('2d', { alpha: false })!
  }
  async init(skin = 0, boss = false) {
    const [a, l, d, t, b] = await Promise.all([
      this.atlas || loadImage('objects'),
      this.landscape || loadImage('islands'),
      this.skin === skin ? this.duck : loadImage('skin' + skin),
      this.toys || loadImage('toys'),
      this.boss || (boss ? loadImage('kraken') : undefined),
    ])
    this.atlas = a
    this.landscape = l
    this.duck = d
    this.toys = t
    this.boss = b
    this.skin = skin
  }
  private backdrop() {
    if (this.world >= 0 && this.view.w)
      this.sky = skyCanvas(this.world, this.view.aspect, this.view.horizon)
  }
  resize(w: number, h: number) {
    const v = this.view
    if (w === v.w && h === v.h) return
    v.resize(w, h)
    this.resolution(Math.min(2, devicePixelRatio || 1, Math.sqrt(1_560_000 / (w * h))))
    this.backdrop()
  }
  private resolution(scale: number) {
    this.samples = -6
    this.frameTime = 0
    this.scale = scale
    this.element.width = Math.round(this.view.w * scale)
    this.element.height = Math.round(this.view.h * scale)
  }
  private tune(dt: number) {
    // Preserve native HUD and text, trim only the water scene on high-DPI
    // devices that cannot sustain their requested resolution.
    if (dt <= 0 || document.hidden || ++this.samples <= 0) return
    this.frameTime += dt
    if (this.samples < 55) return
    const mean = this.frameTime / this.samples
    this.samples = this.frameTime = 0
    if (mean < 0.021) return
    const floor = Math.min(mean > 0.03 ? 1 : 1.33, Math.sqrt(630_000 / (this.view.w * this.view.h)))
    const scale = Math.max(floor, this.scale * 0.84)
    if (scale < this.scale - 0.045) this.resolution(scale)
  }
  reset(run: Run, _skin: number, reduced: boolean) {
    this.view.giant = this.view.energy = this.view.trauma = 0
    this.view.reduced = reduced
    this.path = []
    this.pathStart = 0
    this.drops = []
    this.rate = 0
    this.smash.reset()
    this.view.update(run, 0)
    this.arrangements = planDecor(run.course).sort((a, b) => b.at - a.at)
    if (run.course.world !== this.world) {
      this.world = run.course.world
      this.backdrop()
    }
  }
  private sprite(
    img: HTMLImageElement,
    index: number,
    x: number,
    y: number,
    w: number,
    h = w,
    angle = 0,
    flip = false,
    cols = 3,
  ) {
    const ctx = this.ctx,
      cell = img.width / cols
    ctx.save()
    ctx.translate(x, y)
    if (angle) ctx.rotate(angle)
    if (flip) ctx.scale(-1, 1)
    ctx.drawImage(
      img,
      (index % cols) * cell,
      Math.floor(index / cols) * cell,
      cell,
      cell,
      -w * 0.5,
      -h * 0.5,
      w,
      h,
    )
    ctx.restore()
  }

  private islands(r: Run) {
    const { view: v, ctx } = this
    for (const decor of this.arrangements) {
      const d = sceneryDistance(decor, v.aspect) - r.distance
      if (d < -15 || d > 77) continue
      const idx = sceneKinds.indexOf(decor.kind)
      const boat = idx === 4,
        balloon = idx === 5
      const phase = r.age * (balloon ? 0.87 : 2.67) + decor.at
      const bounce = (balloon ? 0.32 : boat ? 0.047 : 0) * Math.sin(phase)
      const p = v.point(decor.side, decor.elevation + bounce, d)
      const size = decor.size * p.s
      const width = (idx < 4 ? 13 : 7.5) * size
      if (p.x + width * 0.5 < 0 || p.x - width * 0.5 > v.w) continue
      ctx.globalAlpha = clamp((77 - d) / 55, 0, 1)
      if (!balloon) {
        const w = boat ? 1.88 : 4.48
        const h = boat ? 0.45 : 1.3
        ellipse(ctx, p.x, p.y + 0.14 * size, (w + 0.13) * size, (h + 0.13) * size, '#d1ffff85')
        ellipse(ctx, p.x, p.y + 0.14 * size, w * size, h * size, '#007daa8c')
      }
      const anchor = idx < 4 ? 2.78 : 2.08
      this.sprite(
        this.landscape,
        idx,
        p.x,
        p.y - anchor * size,
        width,
        width,
        boat ? 0.048 * Math.cos(phase) : 0,
        decor.side > 0,
      )
    }
    ctx.globalAlpha = 1
  }
  private mark: Stamp = (name, x, y, d, w, h, flat, rotation) => {
    const { ctx, view: v } = this
    const p = v.point(x, y, d)
    if (p.y > v.h + p.s * h * 0.84) return
    ctx.save()
    ctx.translate(p.x, p.y)
    const height = flat ? v.point(x, y, d - h * 0.5).y - v.point(x, y, d + h * 0.5).y : p.s * h
    if (flat) ctx.scale(w * p.s, height)
    ctx.rotate(rotation)
    if (!flat) ctx.scale(w * p.s, height)
    ctx.drawImage(decal(name), -0.5, -0.5, 1, 1)
    ctx.restore()
  }
  private rival(r: Run, b: NonNullable<ReturnType<typeof bossPose>>) {
    const { ctx, view: v, boss } = this
    if (!boss) return
    const p = v.point(b.x, b.y, b.d),
      s = p.s * b.size
    this.mark('foam', b.x, 0.04, b.d, 13.2 * b.size, 7.3 * b.size, true, 0)
    shade(ctx, p.x, p.y, s, 4, 0.56)
    const anim = b.hurt > 0.19 ? 2 : Number(Math.sin(r.age * 3.6) < 0)
    const w = boss.naturalWidth / 3,
      h = boss.naturalHeight / 4
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(b.sink * -0.45)
    ctx.drawImage(boss, anim * w, this.world * h, w, h, -s * 5.1, -s * 6.8 * 0.84, s * 10.2, s * 6.8)
    ctx.restore()
  }
  private item(item: Item, run: Run, d: number) {
    const { view: v, ctx, atlas } = this
    const x = itemX(item, run.distance),
      phase = run.age * 4.55 + item.d * 0.43
    const bob = (item.kind === 'bar' ? 0.049 : 0.075) * Math.sin(phase)
    const p = v.point(x, item.y + bob, d),
      s = v.point(x, 0, d)
    ctx.globalAlpha = clamp((67 - d) / 46, 0, 1)
    itemMarks(item, run, x, d, this.mark)
    switch (item.kind) {
      case 'gem':
        shade(ctx, s.x, s.y, s.s, 0.49, 0.19)
        this.sprite(this.toys, 0, p.x, p.y, p.s * 1.6, p.s * 1.6, 0.1 * Math.sin(phase))
        break
      case 'tentacle': {
        const up = tentacleRise(d, run.course.speed)
        if (!up) break
        const q = v.point(x, 1.55 * up, d)
        const size = 3.95 * q.s
        this.sprite(this.toys, 1, q.x, q.y, size, size * up, 0.096 * Math.sin(phase), x > 0)
        break
      }
      case 'bumper': {
        const q = v.point(x, 1.28 + bob, d)
        shade(ctx, s.x, s.y, s.s, 1.52, 0.36)
        this.sprite(this.toys, 2, q.x, q.y, 3.2 * q.s, 3.2 * q.s, bob * 0.42)
        break
      }
      case 'spinner': {
        const a = rodAngle(item, run.distance, run.course.speed),
          dx = rodHalf * Math.cos(a),
          dz = rodHalf * Math.sin(a)
        const u = v.point(x - dx, item.y, d - dz),
          z = v.point(x + dx, item.y, d + dz)
        const len = Math.hypot(z.x - u.x, z.y - u.y)
        const angle = Math.atan2(z.y - u.y, z.x - u.x)
        shade(ctx, s.x, s.y, s.s, 0.73, 0.32)
        this.sprite(
          this.toys,
          3,
          (u.x + z.x) * 0.5,
          (u.y + z.y) * 0.5,
          (len * 6.26) / (2 * rodHalf),
          6.26 * p.s,
          angle,
        )
        break
      }
      case 'booster': {
        const z = v.point(x, 0.25, d + 1.5),
          u = v.point(x, 0.25, d - 1.5)
        this.sprite(
          this.toys,
          4,
          (u.x + z.x) * 0.5,
          (u.y + z.y) * 0.5,
          3.32 * (z.s + u.s) * 0.5,
          ((u.y - z.y) * 3.32) / 3,
        )
        break
      }
      case 'chest':
        shade(ctx, s.x, s.y, s.s, 1, 0.4)
        this.sprite(this.toys, 5, p.x, p.y, 2.02 * p.s, 2.02 * p.s, bob * 0.57)
        break
      case 'coin': {
        shade(ctx, s.x, s.y, s.s, 0.278, 0.09)
        const w = p.s * 0.902
        this.sprite(
          atlas,
          2,
          p.x,
          p.y,
          w * (0.91 + 0.09 * Math.cos(phase * 1.73)),
          w,
          0.06 * Math.sin(phase),
        )
        break
      }
      case 'puffer': {
        shade(ctx, s.x, s.y, s.s, 0.91, 0.34)
        this.sprite(atlas, 0, p.x, p.y, p.s * 2.18, p.s * 2.17, 0.086 * Math.cos(phase))
        break
      }
      case 'bar':
        shade(ctx, s.x, s.y, s.s, 1.63, 0.29)
        this.sprite(atlas, 1, p.x, p.y, p.s * 3.43, p.s * 3.46, 0.028 * Math.cos(phase))
        break
      case 'ramp': {
        const start = v.point(x, 0, d - 2.97),
          end = v.point(x, 0.63, d)
        const height = start.y - end.y
        const width = 3.62 * (start.s + end.s) * 0.5
        this.sprite(atlas, 5, (start.x + end.x) * 0.5, (start.y + end.y) * 0.5, width, height * 1.73)
        break
      }
      case 'ring':
        this.sprite(atlas, 3, p.x, p.y, p.s * 3.7, p.s * 3.66, 0.07 * Math.cos(phase))
        break
    }
    ctx.globalAlpha = 1
  }

  private wake(run: Run) {
    const { view: v, ctx } = this
    const { x, distance: d, height } = run
    if (!this.path.length) {
      this.path = new Array(40).fill(x)
      this.pathStart = d
    }
    while (this.pathStart < d - 0.24) {
      this.path.pop()
      this.path.unshift(x)
      this.pathStart += 0.24
    }
    if (height > 0.84 || run.speed < 0.3) return
    const from = v.point(x, 0, -0.11)
    const alpha = Math.min(1, run.speed / 8) * clamp(1 - height * 1.27, 0, 1)
    const shine = ctx.createLinearGradient(0, from.y, 0, v.h)
    shine.addColorStop(0, run.inBurst ? '#ffff92' : '#e3ffff')
    shine.addColorStop(1, run.inBurst ? '#ffca34b2' : '#bcffff54')
    const path = new Path2D()
    if (run.rainbow) {
      const colors = ['#ff508a', '#ffaf38', '#fff645', '#59ff8f', '#35eaff', '#8d71ff']
      ctx.save()
      ctx.lineCap = 'round'
      ctx.globalAlpha = 0.93 * alpha
      for (let k = 0; k < colors.length; k++) {
        const offset = (k - 2.5) / 2.5
        ctx.beginPath()
        ctx.moveTo(from.x + offset * 0.18 * from.s, from.y)
        for (let i = 1; i < 33; i++) {
          const dx = (d - this.pathStart) / 0.24
          const pos = this.path[i] + (this.path[i - 1] - this.path[i]) * dx
          const p = v.point(pos + offset * (0.24 + 0.046 * i), 0, -i * 0.24)
          ctx.lineTo(p.x, p.y)
          if (p.y > v.h + 24) break
        }
        ctx.strokeStyle = colors[k]
        ctx.lineWidth = 0.36 * from.s
        ctx.stroke()
      }
      ctx.restore()
    }
    for (const sign of [-1, 1]) {
      path.moveTo(from.x + sign * from.s * 0.24, from.y)
      for (let i = 1; i < 35; i++) {
        const dx = (d - this.pathStart) / 0.24
        const pos = this.path[i] + (this.path[i - 1] - this.path[i]) * dx
        const p = v.point(
          pos + sign * (0.326 + 0.05 * i + 0.066 * Math.sin(0.93 * i - run.age * 17)),
          0,
          -i * 0.24,
        )
        path.lineTo(p.x, p.y)
        if (p.y > v.h + 18) break
      }
    }
    ctx.strokeStyle = shine
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const w of [0.54, 0.31, 0.129]) {
      ctx.lineWidth = w * from.s
      ctx.globalAlpha = alpha * (w > 0.4 ? 0.23 : w > 0.2 ? 0.48 : 0.94)
      ctx.stroke(path)
    }
    ctx.globalAlpha = 1
  }
  private player(run: Run) {
    const { view: v, ctx } = this
    const { x, distance, height, steer, age } = run
    const s = v.point(x, 0, 0)
    shade(ctx, s.x, s.y, s.s, 0.76, 0.66)
    const ramp = run.course.items.find(
      (it) => it.kind === 'ramp' && it.d > distance && it.d - distance < 3,
    )
    const dy = ramp && Math.abs(x - ramp.x) < 1.33 ? 0.65 * (1 - (ramp.d - distance) / 3) ** 2 : 0
    const p = v.point(x, 0.42 + Math.max(height, dy) + 0.03 * Math.sin(age * 12), 0)
    const ratio = 1 - Math.abs(steer) * 0.016
    const size = 2.89 * p.s * (1 + v.giant * 0.68)
    const index =
      run.trick && !v.reduced
        ? 7 + (Math.round(run.jumpProgress * 16) % 16)
        : run.flying
          ? run.jumpProgress < 0.5
            ? 23
            : 24
          : Math.round(3 + 3 * steer)
    if (run.guard > 0 && !v.reduced && Math.sin(age * 25) < 0) ctx.globalAlpha = 0.69
    this.sprite(this.duck, index, p.x, p.y, size * ratio, size, steer * 0.12 + v.trauma * 0.32, false, 5)
    ctx.globalAlpha = 1
  }
  private particles(run: Run, dt: number) {
    const { view: v, ctx } = this
    const { x, distance: d } = run
    const add = (x: number, y: number, palette: string[], n: number, force: number, star = false) => {
      for (let i = 0; i < n; i++) {
        const scale = Math.random()
        const life = (palette === paper ? 1.6 : 0.23) + Math.random() * 0.29
        this.drops.push({
          x,
          y,
          d: d + scale - 0.35,
          vx: (Math.random() - 0.5) * force * 1.8,
          vy: scale * force + 0.6,
          ttl: life,
          life,
          size: 0.039 + 0.07 * scale,
          color: palette[i % palette.length],
          star,
        })
      }
    }
    if (!v.reduced) {
      for (const e of run.feedback) {
        if (e.kind === 'coin') add(e.x, e.y, spark, 5, 2.5, true)
        if (e.kind === 'gem') add(e.x, e.y, ['#fff', '#ff2283', '#ff9dff', '#ffde17'], 30, 4.38, true)
        if (e.kind === 'chest' || e.kind === 'fever' || e.kind === 'ko')
          add(e.x, e.y, paper, 50, 5.27, true)
        if (e.kind === 'crash') {
          v.trauma = 1
          add(x, 0.6, spray, 28, 5)
        }
        if (e.kind === 'smash' || e.kind === 'ring' || e.kind === 'boost')
          add(e.x, e.y, spark, 20, 4, true)
        if (e.kind === 'land' || e.kind === 'jump' || e.kind === 'launch') add(x, 0.11, spray, 27, 4.25)
        if (e.kind === 'clear') add(x, 1.7, paper, 70, 6, true)
      }
    }
    if (run.height < 0.12 && run.outcome === 'racing') {
      this.rate += dt * run.speed * (v.reduced ? 1 : 5)
      while (this.rate >= 1) {
        this.rate--
        const dir = Math.random() > 0.5 ? -1 : 1
        add(x + 0.32 * dir, 0.044, run.inBurst ? spark : spray, 1, 2.61)
        const p = this.drops[this.drops.length - 1]
        p.vx = dir * (Math.abs(p.vx) + 0.79)
        p.d -= 0.45
      }
    }
    for (let i = this.drops.length - 1; i >= 0; --i) {
      const q = this.drops[i]
      q.life -= dt
      if (q.life <= 0 || q.y < -0.07 || q.d < d - 11) {
        this.drops[i] = this.drops[this.drops.length - 1]
        this.drops.pop()
        continue
      }
      q.vy -= dt * (q.ttl > 1 ? 8 : 12.5)
      q.y += q.vy * dt
      q.x += q.vx * dt
      const p = v.point(q.x, q.y, q.d - d)
      if (p.y > v.h + 24) continue
      const s = q.size * p.s * Math.min(1, (q.life * 2.14) / q.ttl)
      if (q.star) {
        ctx.fillStyle = q.color
        ctx.beginPath()
        ctx.moveTo(p.x, p.y - 1.45 * s)
        for (let a = 1; a < 8; ++a) {
          const l = a % 2 ? 0.41 : 1.44
          ctx.lineTo(p.x + s * l * Math.sin((a * Math.PI) / 4), p.y - s * l * Math.cos((a * Math.PI) / 4))
        }
        ctx.fill()
      } else ellipse(ctx, p.x, p.y, s, s * 1.28, q.color)
    }
  }

  draw(run: Run, dt: number) {
    const { view: v, ctx } = this
    this.tune(dt)
    v.update(run, dt)
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    const { w, h } = v
    ctx.drawImage(this.sky!, 0, 0, w, h)
    this.lagoon.draw(ctx, v, run.age, this.world)
    this.islands(run)
    waterMarks(run, this.mark)
    const boss = bossPose(run, v)
    if (boss) this.rival(run, boss)
    const end = run.course.length - run.distance
    if (end < 77) {
      const p = v.point(0, 2.4, end)
      ctx.globalAlpha = clamp((77 - end) / 51, 0, 1)
      this.sprite(this.atlas, 4, p.x, p.y, p.s * 14.8)
      ctx.globalAlpha = 1
    }
    const { items } = run.course
    for (let i = items.length - 1; i >= run.firstVisible; i--) {
      const it = items[i],
        d = it.d - run.distance
      if (d > 65 || !v.visible(it, d) || (boss && d > boss.d + 1.1)) continue
      this.item(it, run, d)
    }
    this.wake(run)
    this.smash.animate(run, dt, v.reduced, (x, y, d, angle) => {
      const p = v.point(x, y, d)
      this.sprite(this.atlas, 0, p.x, p.y, p.s * 2.18, p.s * 2.18, angle)
    })
    this.player(run)
    if (boss) volley(run, v, boss, this.mark)
    this.particles(run, dt)
  }
  dispose() {
    this.element.width = 1
    this.element.height = 1
  }
}
