import {
  CanvasTexture,
  Fog,
  Mesh,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  PlaneGeometry,
  MeshBasicMaterial,
} from 'three'
import { SurfDuck } from '../art/duck'
import { makeScenery, type SceneryKind } from '../art/islands'
import { makeProp, type Prop } from '../art/props'
import { makeToy, type Toy } from '../art/toys'
import { makeKraken } from '../art/kraken'
import { itemMarks, waterMarks, bossPose, volley, decal, marks, type Stamp } from './signals'
import { rodAngle, tentacleRise } from '../game/hazards'
import { Splash } from './splash'
import { itemX } from '../game/course'
import type { Run } from '../game/run'
import { Batch } from './batch'
import { Effects, groundShadows } from './effects'
import { lightScene } from './lights'
import { palettes, skyCanvas } from './sky'
import { View, type Renderer } from './view'
import { Water } from './water'

import { planDecor, sceneryDistance, sceneKinds, type Decor } from './decor'
function getBatches() {
  const props = {} as Record<Prop, Batch>
  for (const key of ['coin', 'bar', 'puffer', 'ramp', 'ring', 'finish'] as const) {
    const m = makeProp(key)
    props[key] = Batch.fromMesh(m, key === 'coin' ? 76 : 16)
  }
  const toys = {} as Record<Toy, Batch>
  for (const kind of ['gem', 'tentacle', 'bumper', 'spinner', 'booster', 'chest'] as const) {
    toys[kind] = Batch.fromMesh(makeToy(kind), 12)
  }
  const signs = {} as Record<(typeof marks)[number], Batch>
  for (const name of marks) {
    const map = new CanvasTexture(decal(name))
    map.colorSpace = SRGBColorSpace
    const mat = new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    const batch = (signs[name] = new Batch(new PlaneGeometry(), mat, name === 'turbo' ? 28 : 16))
    batch.renderOrder = name === 'danger' || name === 'spark' ? 5 : 1
  }
  const decor = {} as Record<SceneryKind, Batch>
  for (const key of sceneKinds) decor[key] = Batch.fromMesh(makeScenery(key).children[0] as Mesh, 16)
  return { props, decor, toys, signs }
}

export class WebGLRace implements Renderer {
  readonly element: HTMLCanvasElement
  readonly view = new View()
  readonly scene = new Scene()
  private readonly renderer: WebGLRenderer
  private readonly camera = new PerspectiveCamera(60, 1, 0.2, 184)
  private readonly duck = new SurfDuck()
  private readonly water = new Water()
  private readonly effects = new Effects()
  private smash = new Splash()
  private readonly shadows = groundShadows()
  private readonly items = getBatches()
  private readonly all = [
    ...Object.values(this.items.props),
    ...Object.values(this.items.decor),
    ...Object.values(this.items.toys),
    ...Object.values(this.items.signs),
    this.shadows,
  ]
  private world = -1
  private boss?: ReturnType<typeof makeKraken>
  private arrangement: Decor[] = []
  private sky?: CanvasTexture
  private pixelScale = 1
  private ceiling = 1
  private warm = 0
  private frameSum = 0

  constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.element = canvas
    this.renderer = new WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = SRGBColorSpace
    lightScene(this.scene)
    this.scene.add(this.duck.root, ...this.all, this.water.root, this.effects.root)
  }
  reset(run: Run, skin: number, reduced: boolean) {
    this.view.giant = this.view.energy = this.view.trauma = 0
    this.view.reduced = reduced
    this.duck.setSkin(skin)
    this.effects.reset(skin)
    this.smash.reset()
    this.arrangement = planDecor(run.course)
    if (this.boss && (!run.course.stage?.health || this.world !== run.course.world)) {
      this.boss.dispose()
      this.boss = undefined
    }
    if (run.course.stage?.health && !this.boss) {
      this.boss = makeKraken(run.course.world)
      this.scene.add(this.boss.root)
    }
    this.view.update(run, 0)
    if (this.world !== run.course.world) {
      this.world = run.course.world
      this.setSky()
    }
    this.warm = -6
    this.frameSum = 0
  }
  private setSky() {
    if (this.world < 0 || !this.view.w) return
    this.sky?.dispose()
    const v = this.view
    this.sky = new CanvasTexture(skyCanvas(this.world, v.aspect, v.horizon))
    this.sky.colorSpace = SRGBColorSpace
    this.scene.background = this.sky
    this.scene.fog = new Fog(palettes[this.world].haze, 18, 79)
  }
  resize(w: number, h: number) {
    const v = this.view
    if (v.w === w && v.h === h) return
    v.resize(w, h)
    this.ceiling = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2_200_000 / (w * h)))
    this.pixelScale = this.ceiling
    this.renderer.setPixelRatio(this.pixelScale)
    this.renderer.setSize(w, h, false)
    this.setSky()
  }

  private quality(dt: number) {
    // Drop pixel cost before sacrificing simulation ticks on slower WebViews.
    if (dt <= 0 || document.hidden) return
    if (++this.warm <= 0) return
    this.frameSum += dt
    if (this.warm < 36) return
    const mean = this.frameSum / this.warm
    const floor = Math.min(0.8, Math.sqrt(360_000 / (this.view.w * this.view.h)))
    let scale = this.pixelScale
    if (mean > 0.031) scale = Math.max(floor, scale * 0.83)
    if (mean < 0.018) scale = Math.min(this.ceiling, scale * 1.07)
    if (Math.abs(scale - this.pixelScale) > 0.046) {
      this.pixelScale = scale
      this.renderer.setPixelRatio(scale)
    }
    this.frameSum = 0
    this.warm = 0
  }

  private scenery(run: Run) {
    const { decor } = this.items
    const { view: v, shadows } = this
    for (const p of this.arrangement) {
      const d = sceneryDistance(p, v.aspect) - run.distance
      if (d < -13 || d > 77) continue
      const boat = p.kind === 'sailboat',
        balloon = p.kind === 'balloon'
      const x = v.road(d) + p.side
      const r = p.size
      const bob = balloon ? 0.32 : boat ? 0.047 : 0
      const wave = run.age * (balloon ? 0.87 : 2.67) + p.at
      decor[p.kind].put(
        x,
        p.elevation + bob * Math.sin(wave),
        -d,
        r,
        r,
        r,
        0,
        p.turn,
        boat ? 0.073 * Math.cos(wave) : 0,
      )
      if (balloon) continue
      const s = boat ? 3.93 : 11.05
      shadows.put(x, -0.012, -d, s * r, 1, (boat ? 1.82 : 9.64) * r, 0, p.turn, 0, 0x075a87)
    }
  }

  private mark: Stamp = (name, x, y, d, w, h, flat, rotation) => {
    this.items.signs[name].put(
      this.view.road(d) + x,
      y,
      -d,
      w,
      h,
      1,
      flat ? -Math.PI / 2 : 0,
      flat ? -rotation : 0,
      flat ? 0 : -rotation,
    )
  }
  private objects(run: Run) {
    const { view: v, shadows } = this
    const { props, toys } = this.items
    const { items, length } = run.course
    const a = run.age
    waterMarks(run, this.mark)
    const b = bossPose(run, v)
    if (this.boss) {
      const root = this.boss.root
      root.visible = !!b
      if (b) {
        const x = v.road(b.d) + b.x
        root.position.set(x, b.y, -b.d)
        root.scale.setScalar(b.size)
        root.rotation.set(0, 0.11 * Math.sin(run.age), b.sink * 0.47)
        this.boss.animate(run.age, b.hurt, 1 - run.bossHealth / run.course.stage!.health!)
        this.mark('foam', b.x, 0.04, b.d, 13.2 * b.size, 7.3 * b.size, true, 0)
        shadows.put(x, 0.016, -b.d, 10 * b.size, 1, 5 * b.size, 0, 0, 0, 0x05164e)
        volley(run, v, b, this.mark)
      }
    }
    for (let i = run.firstVisible; i < items.length; i++) {
      const it = items[i]
      const d = it.d - run.distance
      if (d > 64 || (b && d > b.d + 1.1)) break
      if (!v.visible(it, d)) continue
      const lane = itemX(it, run.distance)
      const x = v.road(d) + lane
      itemMarks(it, run, lane, d, this.mark)
      const y = it.y
      const tilt = -Math.atan(v.road(d + 1) - v.road(d))
      switch (it.kind) {
        case 'gem':
          toys.gem.put(
            x,
            y + 0.066 * Math.sin(a * 5),
            -d,
            1.07,
            1.07,
            1.07,
            -0.09,
            0.47 * Math.sin(a * 3.9),
            0.073 * Math.cos(a * 4),
          )
          shadows.put(x, 0, -d, 1.1, 1, 0.82, 0, 0, 0, 0x8b266f)
          break
        case 'bumper':
          toys.bumper.put(
            x,
            0.055 * Math.sin(a * 4 + it.d),
            -d,
            1,
            1,
            1,
            0,
            tilt,
            0.03 * Math.cos(a * 3 + it.d),
          )
          shadows.put(x, 0, -d, 3.45, 1, 1.72, 0, tilt, 0, 0x063570)
          break
        case 'tentacle': {
          const up = tentacleRise(d, run.course.speed)
          if (up > 0) toys.tentacle.put(x, 0, -d, 1, up, 1, 0, tilt, 0.114 * Math.sin(a * 4 + it.d))
          break
        }
        case 'booster':
          toys.booster.put(x, 0, -d, 1, 1, 1, 0, tilt, 0)
          break
        case 'chest':
          toys.chest.put(
            x,
            0.07 * Math.sin(a * 4) + 0.05,
            -d,
            1,
            1,
            1,
            0,
            tilt + 0.13 * Math.cos(a * 4),
            0,
          )
          break
        case 'spinner': {
          const rot = rodAngle(it, run.distance, run.course.speed)
          toys.spinner.put(x, y, -d, 1, 1, 1, 0, rot, 0)
          shadows.put(x, 0.03, -d, 6.12, 1, 1.08, 0, rot, 0, 0x023450)
          break
        }
        case 'coin': {
          const phase = a * 4.55 + it.d * 0.43
          props.coin.put(
            x,
            y + 0.065 * Math.sin(phase),
            -d,
            1,
            1,
            1,
            -0.13,
            0.58 * Math.sin(phase),
            0.05 * Math.cos(phase),
          )
          shadows.put(x, 0, -d, 0.73, 1, 0.54, 0, 0, 0, 0x037da8)
          break
        }
        case 'bar':
          props.bar.put(
            x,
            y - 0.05 + 0.055 * Math.sin(a * 3 + it.d),
            -d,
            1,
            1,
            1,
            -0.076,
            tilt,
            0.02 * Math.cos(a * 3),
          )
          shadows.put(x, 0, -d, 3.5, 1, 1.3, 0, tilt, 0, 0x063570)
          break
        case 'puffer': {
          const phase = it.d + 3.45 * a
          props.puffer.put(
            x,
            y + 0.084 * Math.sin(phase),
            -d,
            1,
            1 + 0.043 * Math.cos(phase),
            1,
            -0.16,
            tilt + 0.18 * Math.sin(phase),
            0.071 * Math.cos(phase),
          )
          shadows.put(x, 0, -d, 2.04, 1, 1.68, 0, 0, 0, 0x033972)
          break
        }
        case 'ramp':
          props.ramp.put(x, 0, -d, 1, 1, 1, 0, tilt, 0)
          shadows.put(x, 0, -d + 1.5, 3.35, 1, 4.5, 0, tilt, 0, 0x194e89)
          break
        case 'ring':
          props.ring.put(x, y, -d, 1, 1, 1, 0, tilt, 0.058 * Math.sin(a * 4))
      }
    }
    const end = length - run.distance
    if (end < 77)
      props.finish.put(v.road(end), 0, -end, 1, 1, 1, 0, -Math.atan(v.road(end + 1) - v.road(end)), 0)
  }
  private player(run: Run) {
    const { x, height, steer, age, jumpProgress: p } = run
    const v = this.view
    const spin = run.trick && !v.reduced ? Math.PI * 2 * p * p * (3 - 2 * p) : 0
    const bob = 0.021 * Math.sin(age * 12)
    const duck = this.duck.root
    const onRamp = run.course.items.find(
      (it) => it.kind === 'ramp' && it.d > run.distance && it.d - run.distance < 3,
    )
    let dy = 0
    if (onRamp && Math.abs(x - onRamp.x) < 1.33) dy = 0.66 * (1 - (onRamp.d - run.distance) / 3) ** 2
    const crash = run.sinceImpact < 0.32 && !v.reduced ? Math.sin(run.sinceImpact * 11) : 0
    duck.position.set(x, Math.max(dy, height) + bob + 0.014 + 0.23 * crash, 0)
    duck.rotation.set(
      0.056 + 0.023 * Math.sin(age * 6) + dy * 0.28 + (run.flying ? 0.32 * Math.cos(p * Math.PI) : 0),
      spin - 0.39 * steer,
      -steer * 0.316 + crash * 0.39,
      'YXZ',
    )
    const flash = run.guard > 0 && !v.reduced && Math.sin(age * 25) < 0 ? 0.91 : 1
    duck.scale.setScalar(flash * (1 + 0.68 * v.giant))
    this.duck.animate(age, steer, Math.min(1, height / 1.5), v.energy)
    this.shadows.put(
      x,
      0.006,
      0,
      1.73 + height * 0.21,
      1,
      2.67 + height * 0.13,
      0,
      -0.39 * steer,
      0,
      0x00345a,
    )
    if (run.inBurst) this.shadows.put(x, 0.009, 0, 3.48, 1, 4.44, 0, 0, 0, 0xffed26)
  }
  draw(run: Run, dt: number) {
    this.quality(dt)
    const { camera, view: v } = this
    v.update(run, dt)
    camera.fov = (2 * Math.atan(0.5 / v.f) * 180) / Math.PI
    camera.aspect = v.aspect
    camera.position.set(v.x, v.y, v.z)
    camera.rotation.set(-v.pitch, 0, v.tilt, 'YXZ')
    camera.updateProjectionMatrix()
    for (const batch of this.all) batch.count = 0
    this.water.sync(v, run.age, this.world)
    this.scenery(run)
    this.objects(run)
    this.smash.animate(run, dt, v.reduced, (x, y, d, a) =>
      this.items.props.puffer.put(x + v.road(d), y, -d, 1, 1, 1, 0.24 * a, 0, -a),
    )
    this.player(run)
    this.effects.sync(run, v, dt)
    for (const batch of this.all) batch.upload()
    this.renderer.render(this.scene, camera)
  }
  dispose() {
    this.boss?.dispose()
    for (const mark of Object.values(this.items.signs))
      (mark.material as MeshBasicMaterial).map?.dispose()
    this.sky?.dispose()
    this.water.dispose()
    ;(this.shadows.material as import('three').MeshBasicMaterial).map?.dispose()
    this.duck.dispose()
    this.scene.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose()
        for (const mat of Array.isArray(node.material) ? node.material : [node.material]) mat.dispose()
        if (node instanceof Batch) node.dispose()
      }
    })
    this.renderer.dispose()
    if (!this.renderer.getContext().isContextLost()) this.renderer.forceContextLoss()
  }
}
