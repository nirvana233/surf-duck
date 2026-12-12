import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LinearMipMapLinearFilter,
  Mesh,
  MeshPhongMaterial,
  RepeatWrapping,
  ShaderMaterial,
} from 'three'
import { HALF_WIDTH, randomSource } from '../game/course'
import { palettes } from './sky'
import type { View } from './view'

// A periodic cellular field, generated once. Three channels carry caustics,
// distance to the nearest ripple, and noise. No video or frame-by-frame upload.
function ripples() {
  const N = 192,
    count = 10
  const data = new Uint8Array(N * N * 4)
  const rng = randomSource(6377)
  const pts = Array.from({ length: count * count }, () => [rng() * 0.76 + 0.12, rng() * 0.76 + 0.12])
  for (let i = 0; i < N * N; i++) {
    const x = ((i % N) / N) * count,
      y = (Math.floor(i / N) / N) * count
    const fx = Math.floor(x),
      fy = Math.floor(y)
    let near = 2,
      second = 2
    for (let v = fy - 1; v <= fy + 1; v++)
      for (let u = fx - 1; u <= fx + 1; u++) {
        const off = pts[((v + count) % count) * count + ((u + count) % count)]
        const d = (x - u - off[0]) ** 2 + (y - v - off[1]) ** 2
        if (d < near) {
          second = near
          near = d
        } else if (d < second) second = d
      }
    const edge = Math.sqrt(second) - Math.sqrt(near)
    data[i * 4] = 255 * Math.exp(-edge * 10.5)
    data[i * 4 + 1] = Math.min(255, Math.sqrt(near) * 268)
    data[i * 4 + 2] = Math.min(255, Math.sqrt(second) * 202)
    data[i * 4 + 3] = 255 * rng()
  }
  const texture = new DataTexture(data, N, N)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = LinearMipMapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

function ocean() {
  const geometry = new BufferGeometry()
  // Only the longitudinal axis needs subdivision for the winding course.
  const positions: number[] = [],
    idx: number[] = []
  for (let i = 0; i <= 154; i++) {
    const z = 19 - i
    positions.push(-190, -0.022, z, 190, -0.022, z)
    const n = i * 2
    if (i > 0) idx.push(n - 2, n - 1, n, n - 1, n + 1, n)
  }
  geometry.setIndex(idx)
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  const uniforms = {
    time: { value: 0 },
    positionZ: { value: 0 },
    bend: { value: 1 },
    phase: { value: 0 },
    base: { value: 0 },
    slope: { value: 0 },
    ripple: { value: ripples() },
    lane: { value: new Color() },
    sea: { value: new Color() },
    haze: { value: new Color() },
    deep: { value: new Color() },
    mist: { value: 0 },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 water;
      uniform float positionZ, bend, phase,base,slope;
      void main(){
        float d=-position.z;
        float s=d+positionZ;
        float curve=bend*(sin(.053*s+phase)*3.85+sin(.086*s+phase*.55)*1.72);
        float x=position.x+curve-base-slope*d*(.94/(1.+abs(d)*.012));
        water=vec3(position.x,d,x);
        gl_Position=projectionMatrix*viewMatrix*vec4(x,position.y,position.z,1.);
      }`,
    fragmentShader: `
      varying vec3 water;
      uniform sampler2D ripple;
      uniform float time,positionZ,mist;
      uniform vec3 lane,sea,deep,haze;
      void main(){
        float d=water.y;
        float t=time*.48;
        float s=d+positionZ;
        float across=abs(water.x);
        float edge=abs(across-4.60);
        float inner=1.-smoothstep(4.59,4.63,across);
        vec2 uv=vec2(water.x*.065,s*.086);
        vec2 roll=texture2D(ripple,uv*.53+vec2(-.027,.014)*t).gb;
        vec4 a=texture2D(ripple,uv+roll*.075+vec2(.027,-.014)*t);
        vec4 b=texture2D(ripple,uv*vec2(1.47,2.1)-roll*.056+vec2(-.046,.065)*t);
        float cell=0.26*a.r + b.r*.14 + a.g*.09;
        float pale= .87-.58*smoothstep(0.,35.,d)+.18*roll.x;
        vec3 color=mix(sea,mix(deep,lane,pale),inner);
        color=mix(color,vec3(.38,.98,1.),cell);
        float glint=smoothstep(.64,.89,a.g+b.b*.42)*smoothstep(.13,.89,b.r);
        color=mix(color,vec3(.95,1.,1.),glint+.13*a.r*b.r);
        float dist=edge+.072*a.r+.13*b.g;
        float foam=.94*(1.-smoothstep(.33,.61,dist)) + (1.-smoothstep(.48,.89,dist))*.25*b.r;
        color=mix(color,vec3(.90,1.,1.),foam);
        color*=.97+.03*roll.y;
        color=mix(color,haze,smoothstep(14.,121.,d)+.095*mist*(1.-smoothstep(12.,42.,d)));
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

// Inflatable lane dividers. Sections share the same path as hazards and coins.
class Floats {
  readonly root: Mesh
  private positions: Float32BufferAttribute
  private colors: Float32BufferAttribute
  private readonly profile = 12
  private readonly segments = 52
  private readonly step = 2.2
  private world = -1
  private lastPart = NaN
  private paint = new Color()
  constructor() {
    const n = this.profile
    const geom = new BufferGeometry()
    const indices: number[] = [],
      normals: number[] = []
    for (let part = 0; part < this.segments * 2; part++) {
      const t = part * n * 4
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          normals.push(Math.cos(a), Math.sin(a), j === 0 ? 0.42 : j === 3 ? -0.42 : 0)
          if (j === 3) continue
          const ix = t + j * n + i,
            nx = t + j * n + ((i + 1) % n)
          indices.push(ix, ix + n, nx, nx, ix + n, nx + n)
        }
      }
    }
    this.positions = new Float32BufferAttribute(new Float32Array(normals.length), 3)
    this.colors = new Float32BufferAttribute(new Float32Array(normals.length), 3)
    geom.setAttribute('position', this.positions)
    geom.setAttribute('color', this.colors)
    geom.setAttribute('normal', new Float32BufferAttribute(normals, 3))
    geom.setIndex(indices)
    this.root = new Mesh(
      geom,
      new MeshPhongMaterial({ vertexColors: true, shininess: 42, specular: 0x555555, side: DoubleSide }),
    )
    this.root.frustumCulled = false
  }
  sync(v: View, world: number) {
    const n = this.profile,
      first = Math.floor(v.distance / this.step) - 7
    const repaint = this.world !== world || first !== this.lastPart
    this.world = world
    this.lastPart = first
    for (let seg = 0; seg < this.segments; seg++) {
      const part = seg + first
      const tint = part % 2 ? palettes[world].rail : '#fffef1'
      const base = this.paint.set(tint)
      for (let j = 0; j < 4; j++) {
        const off = j === 0 || j === 1 ? j * 0.037 : 1 - (3 - j) * 0.037
        const d = (part + off) * this.step - v.distance
        const center = v.road(d)
        const atEnd = j === 0 || j === 3
        const radius = atEnd ? 0.223 : 0.268
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          const y = 0.117 + radius * Math.sin(a)
          const x = radius * Math.cos(a)
          const a0 = (seg * 4 + j) * n + i,
            a1 = a0 + this.segments * n * 4
          this.positions.setXYZ(a0, center - HALF_WIDTH + x, y, -d)
          this.positions.setXYZ(a1, center + HALF_WIDTH + x, y, -d)
          if (repaint) {
            const f = (atEnd ? 0.74 : 1) * (0.68 + 0.37 * Math.max(0, Math.sin(a)))
            this.colors.setXYZ(a0, base.r * f, base.g * f, base.b * f)
            this.colors.setXYZ(a1, base.r * f, base.g * f, base.b * f)
          }
        }
      }
    }
    this.positions.needsUpdate = true
    if (repaint) this.colors.needsUpdate = true
  }
}

export class Water {
  readonly root = new Group()
  private sea = ocean()
  private rails = new Floats()
  constructor() {
    this.root.add(this.sea, this.rails.root)
  }
  sync(v: View, time: number, world: number) {
    const u = this.sea.material.uniforms
    const palette = palettes[world]
    u.time.value = time
    u.phase.value = v.ph
    u.slope.value = v.slope
    u.bend.value = v.amount
    u.base.value = v.center
    u.positionZ.value = v.distance
    u.lane.value.set(palette.lane).convertLinearToSRGB()
    u.deep.value.set(palette.deep).convertLinearToSRGB()
    u.haze.value.set(palette.haze).convertLinearToSRGB()
    u.sea.value.set(palette.sea).convertLinearToSRGB()
    u.mist.value = v.energy
    this.rails.sync(v, world)
  }
  dispose() {
    this.sea.material.uniforms.ripple.value.dispose()
  }
}
