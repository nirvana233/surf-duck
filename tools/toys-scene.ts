/** Bake-only camera rig for the six square Canvas fallback frames. */
import { OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { makeToy, type Toy } from '../src/art/toys'
import { lightScene } from '../src/render/lights'

// Kind, full width in world units, camera target height, camera elevation.
const cells: [Toy, number, number, number][] = [
  ['gem', 1.48, 0, 0.11],
  ['tentacle', 3.95, 1.55, 0.16],
  ['bumper', 3.2, 1.28, 0.16],
  ['spinner', 6.26, 0, 0.3],
  ['booster', 3.32, 0, Math.PI / 2],
  ['chest', 1.98, 0.675, 0.22],
]

function bakeToys(size: number) {
  const gpu = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  gpu.setSize(size * 3, size * 2, false)
  gpu.setClearColor(0, 0)
  gpu.setScissorTest(true)
  const scene = new Scene()
  lightScene(scene)
  for (const [i, [kind, width, y, a]] of cells.entries()) {
    const r = width * 0.5,
      camera = new OrthographicCamera(-r, r, r, -r, 0.1, 80)
    camera.position.set(0, y + 25 * Math.sin(a), 25 * Math.cos(a))
    camera.up.set(0, Math.cos(a), -Math.sin(a))
    camera.lookAt(0, y, 0)
    const sx = (i % 3) * size,
      sy = (1 - Math.floor(i / 3)) * size
    gpu.setViewport(sx, sy, size, size)
    gpu.setScissor(sx, sy, size, size)
    const mesh = makeToy(kind)
    scene.add(mesh)
    gpu.render(scene, camera)
    scene.remove(mesh)
  }
  const data = gpu.domElement.toDataURL().split(',')[1]
  gpu.dispose()
  return data
}

Object.assign(window, { bakeToys })
