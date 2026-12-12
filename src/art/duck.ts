import { Group, Mesh, type BufferGeometry } from 'three'
import { body, board, wing } from './duck-body'
import { head, eyes, closedEyes } from './duck-face'
import { toyMaterial, sin, cos } from './duck-mesh'
import { SKINS } from './duck-palettes'

export { SKINS }

/**
 * Local origin at the waterline, looking down -Z. The game owns the root
 * transform. All internal animations are functions of simulation time so a
 * paused or replayed run can reproduce a pose exactly.
 */
export class SurfDuck {
  readonly root = new Group()
  private readonly toy = toyMaterial()
  private readonly torso = new Group()
  private readonly neck = new Group()
  private readonly pieces: Mesh[] = []
  private readonly left = new Group()
  private readonly right = new Group()
  private readonly gaze = new Group()
  private readonly lids = new Group()
  private skin = -1

  constructor() {
    this.root.add(this.torso)
    this.torso.add(this.neck, this.left, this.right)
    this.neck.add(this.gaze, this.lids)
    this.left.position.set(-0.349, 0.401, -0.065)
    this.right.position.set(0.349, 0.401, -0.065)
    this.gaze.position.y = 0.052
    this.neck.scale.set(1.055, 1, 1.04)
    this.setSkin(0)
    this.animate(0, 0, 0, 0)
  }

  setSkin(index: number): void {
    if (!SKINS[index]) index = 0
    if (index === this.skin) return
    this.clear()
    this.skin = index
    this.add(this.root, board(index))
    this.add(this.torso, body(index))
    this.add(this.neck, head(index))
    this.add(this.gaze, eyes(index))
    this.add(this.lids, closedEyes(index))
    this.add(this.left, wing(index, -1))
    this.add(this.right, wing(index, 1))
  }

  private add(parent: Group, geometry: BufferGeometry) {
    const mesh = new Mesh(geometry, this.toy)
    parent.add(mesh)
    this.pieces.push(mesh)
  }

  animate(time: number, steer: number, air: number, boost: number): void {
    const beat = time * 4
    const breath = sin(beat)
    const flap = sin(beat * 2.7)
    this.torso.position.y = 0.01 * breath
    this.torso.rotation.set(-0.036 * boost - 0.058 * air, 0, -0.085 * steer)
    this.neck.position.set(0, 0.811 + 0.008 * breath, -0.133)
    this.neck.rotation.set(
      0.034 + 0.039 * sin(beat - 0.7) + 0.13 * air - 0.095 * boost,
      0.086 * sin(time * 1.9) - 0.42 * steer,
      0.078 * cos(time * 2.37) - 0.08 * steer,
    )
    const blink = Math.abs(((time + 1.23) % 3.56) - 1.78)
    this.gaze.scale.y = Math.min(1, 0.055 + 11 * blink)
    this.gaze.visible = blink > 0.026
    this.lids.visible = !this.gaze.visible
    const lift = 0.106 * breath + 0.06 * boost + (0.125 + 0.369 * flap) * air
    this.left.rotation.z = -lift - 0.26 * steer
    this.right.rotation.z = lift - 0.26 * steer
    this.toy.uniforms.wave.value = time * 8
    this.toy.uniforms.thrust.value = boost
  }

  private clear() {
    for (const mesh of this.pieces) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    this.pieces.length = 0
  }

  dispose(): void {
    this.clear()
    this.root.removeFromParent()
    this.toy.dispose()
  }
}
