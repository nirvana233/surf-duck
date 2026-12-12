import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhongMaterial,
  Vector3,
} from 'three'

export const tau = Math.PI * 2
export const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)
export const radial = (angle: number, radius = 1) =>
  vec(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)

export const shade = (hex: number, scale: number) => new Color(hex).multiplyScalar(scale)
export const mix = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), t)

type Swatch = Color | number
type Paint = Swatch | ((u: number, v: number) => Swatch)
type Surface = (u: number, v: number, i: number, j: number) => Vector3

/** All the patches of a prop share a single indexed mesh, even across color changes. */
export class IslandMesh {
  private positions: number[] = []
  private colors: number[] = []
  private triangles: number[] = []

  private coincides(index: number, p: Vector3) {
    const j = index * 3
    return (
      (this.positions[j] - p.x) ** 2 +
        (this.positions[j + 1] - p.y) ** 2 +
        (this.positions[j + 2] - p.z) ** 2 <
      1e-12
    )
  }

  patch(cols: number, rows: number, point: Surface, tint: Paint, loop = false) {
    const stride = loop ? cols : cols + 1
    const grid: number[] = []
    const constant = typeof tint === 'number' ? new Color(tint) : tint

    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < stride; i++) {
        const u = i / cols,
          v = j / rows
        const p = point(u, v, i, j)
        // A ring at a pole or a frond's pointed tip collapses to a single vertex.
        const n = grid.length
        if (i && this.coincides(grid[n - 1], p)) {
          grid.push(grid[n - 1])
          continue
        }
        if (j && this.coincides(grid[n - stride], p)) {
          grid.push(grid[n - stride])
          continue
        }
        const c = typeof constant === 'function' ? constant(u, v) : constant
        const color = typeof c === 'number' ? new Color(c) : c
        grid.push(this.positions.length / 3)
        this.positions.push(p.x, p.y, p.z)
        this.colors.push(color.r, color.g, color.b)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const left = j * stride + i
        const right = left + (i === stride - 1 ? 1 - stride : 1)
        const a = grid[left],
          b = grid[right],
          c = grid[left + stride],
          d = grid[right + stride]
        if (a !== b && a !== c) this.triangles.push(a, b, c)
        if (d !== b && d !== c) this.triangles.push(b, d, c)
      }
    }
  }

  /** A stack of [radius,height] rings in local space. */
  lathe(at: Vector3, profile: [number, number][], tint: Paint, sides = 16) {
    this.patch(
      sides,
      profile.length - 1,
      (u, _v, _i, j) => {
        const [r, y] = profile[j]
        const p = radial(u * tau, r)
        p.y = y
        return p.add(at)
      },
      tint,
      true,
    )
  }

  disk(at: Vector3, r: number, h: number, tint: Swatch, sides = 16) {
    const bevel = Math.min(r * 0.12, h * 0.28)
    this.lathe(
      at,
      [
        [0, 0],
        [r - bevel, 0],
        [r, bevel],
        [r, h - bevel],
        [r - bevel, h],
        [0, h],
      ],
      tint,
      sides,
    )
  }

  /** A softly shaded, closed ellipsoid. */
  oval(at: Vector3, rx: number, ry: number, rz: number, tint: Paint, sides = 9, rings = 5) {
    this.patch(
      sides,
      rings,
      (u, v) => {
        const lat = Math.PI * (v - 0.5)
        const p = radial(u * tau, Math.cos(lat))
        return vec(p.x * rx, Math.sin(lat) * ry, p.z * rz).add(at)
      },
      typeof tint === 'number' ? (_u, v) => shade(tint, 0.63 + v * 0.42) : tint,
      true,
    )
  }

  /** Open-ended trim and posts. */
  rod(from: Vector3, to: Vector3, r: number, tint: Swatch, sides = 6, topR = r) {
    const up = to.clone().sub(from).normalize()
    const x = up
      .clone()
      .cross(Math.abs(up.z) < 0.9 ? vec(0, 0, 1) : vec(1, 0, 0))
      .normalize()
    const z = x.clone().cross(up)
    this.patch(
      sides,
      1,
      (u, v) => {
        const radius = v === 0 ? r : topR
        return (v === 0 ? from : to)
          .clone()
          .addScaledVector(x, Math.sin(u * tau) * radius)
          .addScaledVector(z, Math.cos(u * tau) * radius)
      },
      tint,
      true,
    )
  }

  hoop(at: Vector3, radius: number, tube: number, tint: Swatch, sides = 20) {
    this.patch(
      sides,
      5,
      (u, v) => {
        const p = radial(u * tau, radius + tube * Math.cos(v * tau))
        p.y = Math.sin(v * tau) * tube
        return p.add(at)
      },
      tint,
      true,
    )
  }

  build(name: string) {
    const geo = new BufferGeometry()
    geo.setIndex(this.triangles)
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()

    const material = new MeshPhongMaterial({
      vertexColors: true,
      side: DoubleSide,
      specular: 0x34373a,
      shininess: 26,
    })
    const group = new Group()
    group.name = name
    group.add(new Mesh(geo, material))
    return group
  }
}
