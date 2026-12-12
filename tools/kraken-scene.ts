/** Bake the same 3D cast and poses used by WebGL for the Canvas renderer. */
import { Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three'
import { makeKraken } from '../src/art/kraken'

function bakeKraken() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setClearColor(0, 0)
  const scene = new Scene()
  // Match the depth cut at sea level without leaving any opaque water in the sprite.
  const sea = new Mesh(new PlaneGeometry(18, 18), new MeshBasicMaterial({ colorWrite: false }))
  sea.rotation.x = -Math.PI / 2
  sea.renderOrder = -1
  scene.add(sea)
  const width = 768,
    height = 512
  renderer.setSize(width * 3, height * 4, false)
  renderer.setScissorTest(true)
  const tilt = 0.148
  const camera = new OrthographicCamera(-5.1, 5.1, 6.8 * 0.84, -6.8 * 0.16, 0.1, 80)
  camera.position.set(0, 30 * Math.sin(tilt), 30 * Math.cos(tilt))
  camera.lookAt(0, 0, 0)
  for (let i = 0; i < 4; ++i) {
    const actor = makeKraken(i)
    scene.add(actor.root)
    for (let j = 0; j < 3; ++j) {
      renderer.setViewport(j * width, (3 - i) * height, width, height)
      renderer.setScissor(j * width, (3 - i) * height, width, height)
      actor.animate(j === 1 ? Math.PI / 3.6 : 0, j === 2 ? 1 : 0, 0)
      renderer.render(scene, camera)
    }
    console.log('world', i + 1, 'triangles', renderer.info.render.triangles)
    actor.dispose()
  }
  const png = renderer.domElement.toDataURL().split(',')[1]
  renderer.dispose()
  return png
}
Object.assign(window, { bakeKraken })
