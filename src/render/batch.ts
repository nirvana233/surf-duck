import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Object3D,
  type Mesh,
  type Material,
  type BufferGeometry,
} from 'three'

const transform = new Object3D(),
  swatch = new Color()

/** A fixed-capacity instance buffer, rewritten only for visible objects. */
export class Batch extends InstancedMesh {
  constructor(geometry: BufferGeometry, material: Material | Material[], capacity: number) {
    super(geometry, material, capacity)
    this.instanceMatrix.setUsage(DynamicDrawUsage)
    this.frustumCulled = false
    this.count = 0
  }
  static fromMesh(mesh: Mesh, n: number) {
    return new Batch(mesh.geometry, mesh.material, n)
  }
  put(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, tint?: number) {
    if (this.count >= this.instanceMatrix.count) return
    transform.position.set(x, y, z)
    transform.rotation.set(rx, ry, rz, 'YXZ')
    transform.scale.set(sx, sy, sz)
    transform.updateMatrix()
    this.setMatrixAt(this.count, transform.matrix)
    if (tint !== undefined) this.setColorAt(this.count, swatch.set(tint))
    this.count++
  }
  upload() {
    this.visible = this.count > 0
    this.instanceMatrix.needsUpdate = true
    if (this.instanceColor) this.instanceColor.needsUpdate = true
  }
}
