/** This entry is bundled only by bake.mjs. It is never shipped in the game. */
import { Camera, OrthographicCamera, PerspectiveCamera, Scene, WebGLRenderer, type Object3D } from 'three'
import { SurfDuck, SKINS } from '../src/art/duck'
import { lightScene } from '../src/render/lights'
import { makeScenery, type SceneryKind } from '../src/art/islands'
import { makeProp, type Prop } from '../src/art/props'

const gpu = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
gpu.setClearColor(0, 0)
const scene = new Scene()
lightScene(scene)
const duck = new SurfDuck()
const camera = new PerspectiveCamera(27, 1, 0.2, 40)
function ortho(width: number, angle: number, base: number) {
  const r = width / 2
  const cam = new OrthographicCamera(-r, r, r, -r, 0.1, 150)
  cam.position.set(0, base + 25 * Math.sin(angle), 25 * Math.cos(angle))
  cam.lookAt(0, base, 0)
  return cam
}
let sheetWidth = 1,
  sheetHeight = 1,
  unit = 1
function init(w: number, h: number, size: number) {
  sheetWidth = w
  sheetHeight = h
  unit = size
  gpu.setSize(w * size, h * size, false)
  gpu.setScissorTest(true)
}
function frame(i: number, obj: Object3D, cam: Camera) {
  const x = (i % sheetWidth) * unit,
    y = (sheetHeight - 1 - Math.floor(i / sheetWidth)) * unit
  gpu.setViewport(x, y, unit, unit)
  gpu.setScissor(x, y, unit, unit)
  scene.add(obj)
  gpu.render(scene, cam)
  scene.remove(obj)
}
function bake(asset: string) {
  if (asset === 'wardrobe' || asset === 'icon') {
    const icon = asset === 'icon'
    init(icon ? 1 : 3, icon ? 1 : 2, icon ? 768 : 540)
    camera.position.set(0, 1.28, -4.92)
    camera.lookAt(0, 0.677, 0)
    if (icon) gpu.setClearColor(0x1fbffc, 1)
    for (let i = 0; i < (icon ? 1 : SKINS.length); i++) {
      duck.setSkin(i)
      duck.animate(0.12, -1, 0.3, 0)
      duck.root.rotation.set(0, -Math.PI * (icon ? 0.17 : 0.251), 0.024, 'YXZ')
      duck.root.position.y = icon ? -0.05 : 0
      frame(i, duck.root, camera)
    }
    gpu.setClearColor(0, 0)
  } else if (asset.startsWith('skin')) {
    init(5, 5, 358)
    duck.setSkin(+asset.slice(4))
    duck.root.position.set(0, 0, 0)
    const cam = ortho(2.8, 0.605, 0.59)
    for (let i = 0; i < 25; i++) {
      const a = i < 7 ? (i - 3) / 3 : 0
      const angle = i < 7 ? -0.44 * a : i < 23 ? ((i - 7) / 16) * Math.PI * 2 : 0
      duck.animate(Math.max(0, i - 7) * 0.054 + 0.16, a, i < 7 ? 0 : 1, 0)
      duck.root.rotation.set(
        i < 7 ? 0.06 : i === 23 ? 0.23 : i === 24 ? -0.24 : 0.13,
        angle,
        -a * 0.226,
        'YXZ',
      )
      frame(i, duck.root, cam)
    }
  } else if (asset === 'islands') {
    init(3, 2, 888)
    const kinds: SceneryKind[] = ['palms', 'beach', 'lighthouse', 'slide', 'sailboat', 'balloon']
    for (const [i, kind] of kinds.entries()) {
      const island = makeScenery(kind)
      island.rotation.y =
        kind === 'slide' ? 0.4 : kind === 'lighthouse' ? -0.17 : kind === 'sailboat' ? -0.42 : 0.18
      frame(i, island, ortho(i < 4 ? 13 : 7.5, 0.255, i < 4 ? 2.86 : 2.16))
    }
  } else if (asset === 'objects') {
    init(3, 2, 650)
    const props: [Prop, number, number, number][] = [
      ['puffer', 2.18, 0.12, 0],
      ['bar', 3.3, 0.16, 0],
      ['coin', 0.875, 0.05, 0],
      ['ring', 3.7, 0.07, 0.085],
      ['finish', 14.8, 0.19, 2.58],
      ['ramp', 3.6, 0.48, 0.275],
    ]
    for (const [i, [kind, extent, angle, height]] of props.entries()) {
      const prop = makeProp(kind)
      if (kind === 'ramp') prop.position.z = -1.48
      if (kind === 'puffer') prop.rotation.x = -0.08
      frame(i, prop, ortho(extent, angle, height))
    }
  }
  return gpu.domElement.toDataURL().split(',')[1]
}
Object.assign(window, { bake })
