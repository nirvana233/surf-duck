import { DirectionalLight, HemisphereLight, type Scene } from 'three'

export function lightScene(scene: Scene) {
  const sky = new HemisphereLight(0xfffaff, 0x98dffc, 2)
  const sun = new DirectionalLight(0xffeed4, 2.1)
  sun.position.set(-6, 10, 5)
  const rim = new DirectionalLight(0xd1f8ff, 1.3)
  rim.position.set(4, 6, -7)
  scene.add(sky, sun, rim)
}
