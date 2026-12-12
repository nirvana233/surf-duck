import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Color,
} from 'three'
import { clamp } from '../game/course'
import { type Run, type Feedback } from '../game/run'
import { Batch } from './batch'
import type { View } from './view'

export function groundShadows() {
  const texture = document.createElement('canvas')
  texture.width = texture.height = 64
  const ctx = texture.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32)
  grad.addColorStop(0, '#fff')
  grad.addColorStop(0.53, '#ffffffb5')
  grad.addColorStop(0.88, '#ffffff2d')
  grad.addColorStop(1, '#ffffff00')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const geo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const mat = new MeshBasicMaterial({
    transparent: true,
    map: new CanvasTexture(texture),
    depthWrite: false,
    opacity: 0.48,
  })
  const batch = new Batch(geo, mat, 100)
  batch.renderOrder = 1
  return batch
}

const splash = [0xffffff, 0xb3ffff, 0x9cf6ff, 0xf6fffe]
const sparks = [0xffe814, 0xfff583, 0xffc00f, 0xfffefa]
const confetti = [0xff2960, 0xff8222, 0xffeb00, 0x10ebeb, 0x7831ff, 0x6cff5b]
type Particle = {
  x: number
  y: number
  d: number
  dx: number
  dy: number
  dd: number
  life: number
  max: number
  r: number
  tint: number
  kind: 'water' | 'star' | 'confetti'
}

const steps = 26
function wakeMesh() {
  const geometry = new BufferGeometry(),
    indices: number[] = [],
    uvs: number[] = []
  for (let i = 0; i <= steps; i++) {
    const k = i * 2
    if (i < steps) indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    uvs.push(0, i / steps, 1, i / steps)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((steps + 1) * 6), 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      speed: { value: 0 },
      time: { value: 0 },
      color: { value: new Color() },
      boost: { value: 0 },
      rainbow: { value: 0 },
    },
    vertexShader: `
      varying vec2 st;
      void main(){
        st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      uniform float time,speed,boost,rainbow;
      uniform vec3 color;
      void main() {
        float q=st.y, x=abs(st.x*2.-1.);
        float foam=.7 + .033*sin(q*32.-time*16.) + .024*cos(q*45.+time*8.);
        float a=1.-smoothstep(.01,.23,abs(x-foam));
        float smoothTail=1.-smoothstep(.05,1.,q);
        float v=(1.-smoothstep(.01,.38,x))*.38;
        float ripples=sin(q*114.+x*15.-time*24.)*.09;
        vec3 tint=mix(color,vec3(1.,1.,1.),.45+a*.6+ripples);
        if(rainbow>0.5){
          vec3 hue=.59+.41*cos(6.28318*(st.x*1.03+vec3(0.,.66,.33)));
          tint=mix(hue,vec3(1.),.15+a*.7+ripples);
          v=.84;
        }
        gl_FragColor=vec4(tint, (a*.91+v+.1+boost*.1)*smoothTail*speed*(1.-smoothstep(.85,1.,x)));
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return mesh
}
const trails = [0xa7f7ff, 0x5bffdb, 0xff96d4, 0xd3a6ff, 0x80ff83, 0xffce3f]
export class Effects {
  readonly root = new Group()
  private drops = new Batch(new SphereGeometry(1, 6, 4), new MeshBasicMaterial(), 240)
  private paper = new Batch(new PlaneGeometry(1, 1), new MeshBasicMaterial({ side: DoubleSide }), 160)
  private wake = wakeMesh()
  private particles: Particle[] = []
  private path: number[] = []
  private pathStart = 0
  private rate = 0
  private skin = 0
  constructor() {
    this.root.add(this.wake, this.drops, this.paper)
  }
  reset(skin: number) {
    this.skin = skin
    this.particles.length = 0
    this.path.length = 0
    this.pathStart = 0
    this.rate = 0
  }
  private add(
    kind: Particle['kind'],
    x: number,
    y: number,
    d: number,
    dx: number,
    dy: number,
    dd: number,
    r: number,
    life: number,
    tint: number,
  ) {
    if (this.particles.length > 388) this.particles.shift()
    this.particles.push({ kind, x, y, d, dx, dy, dd, r, life, max: life, tint })
  }
  private burst(
    kind: Particle['kind'],
    n: number,
    x: number,
    y: number,
    d: number,
    speed: number,
    palette: number[],
  ) {
    for (let i = 0; i < n; i++) {
      const an = Math.random() * Math.PI * 2
      const pow = speed * (0.26 + Math.random() * 0.74)
      const c = kind === 'confetti',
        w = kind === 'water'
      this.add(
        kind,
        x,
        y,
        d,
        Math.cos(an) * pow,
        pow * (0.45 + Math.random()),
        Math.sin(an) * pow,
        (c ? 0.143 : w ? 0.062 : 0.094) * (0.68 + Math.random() * 0.91),
        c ? 1.4 + Math.random() * 0.68 : 0.35 + Math.random() * 0.31,
        palette[i % palette.length],
      )
    }
  }
  private cue(e: Feedback, r: Run, v: View) {
    const d = r.distance
    switch (e.kind) {
      case 'coin':
        this.burst('star', 4, e.x, e.y, d, 2.1, sparks)
        break
      case 'gem':
        this.burst('star', 31, e.x, e.y, d, 4.38, [0xff3582, 0xffafff, 0xffffff, 0xffdf1a])
        break
      case 'fever':
      case 'chest':
      case 'ko':
        this.burst('confetti', 44, e.x, e.y, d, 4.97, confetti)
        this.burst('star', 20, e.x, e.y, d, 3.8, sparks)
        break
      case 'crash':
        this.burst('water', 33, e.x, e.y, d, 5, [...splash, 0xff4038])
        v.trauma = 1
        break
      case 'smash':
        this.burst('star', 17, e.x, e.y, d, 4.2, confetti)
        break
      case 'jump':
      case 'launch':
      case 'land':
        this.burst('water', e.kind === 'land' ? 27 : 14, e.x, 0.1, d, 4.5, splash)
        break
      case 'ring':
        this.burst('star', 20, e.x, e.y, d, 3.9, sparks)
        break
      case 'boost':
        this.burst('star', 18, r.x, r.height + 0.5, d, 4, sparks)
        break
      case 'clear':
        for (const s of [-1, 1]) this.burst('confetti', 65, r.x + s * 2.7, 1, d + 1, 8, confetti)
    }
  }
  private trail(r: Run, v: View) {
    const u = this.wake.material.uniforms
    const x = r.x
    const d = r.distance
    const onWater = r.height < 0.08
    if (this.path.length === 0) {
      this.pathStart = d
      this.path = new Array(steps + 3).fill(x)
    }
    const spacing = 0.29
    while (this.pathStart + spacing < d) {
      this.pathStart += spacing
      this.path.pop()
      this.path.unshift(x)
    }
    const p = this.wake.geometry.attributes.position
    const delta = (d - this.pathStart) / spacing
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const last = i === 0 ? x : this.path[i - 1]
      const prev = this.path[i]
      const mid = (i === 0 ? x : prev + (last - prev) * delta) + v.road(-i * spacing)
      const h = 0.29 + 1.79 * t + 0.32 * Math.sqrt(t)
      p.setXYZ(2 * i, mid - h, 0.002, i * spacing)
      p.setXYZ(2 * i + 1, mid + h, 0.002, i * spacing)
    }
    p.needsUpdate = true
    u.color.value.set(r.inBurst ? 0xffce50 : trails[this.skin]).convertLinearToSRGB()
    u.speed.value = clamp(r.speed / 6, 0, 1) * (onWater ? 1 : Math.max(0, 1 - r.height * 1.35))
    u.time.value = r.age
    u.boost.value = v.energy
    u.rainbow.value = Number(r.rainbow)
  }
  sync(run: Run, view: View, dt: number) {
    this.trail(run, view)
    const { distance: d, x, speed, age } = run
    this.drops.count = 0
    this.paper.count = 0
    if (!view.reduced) {
      for (const cue of run.feedback) this.cue(cue, run, view)
    }
    if (run.height < 0.16 && run.outcome === 'racing') {
      this.rate += dt * (view.reduced ? 1.7 : 6.1) * speed
      while (this.rate >= 1) {
        --this.rate
        const dir = Math.random() > 0.5 ? -1 : 1
        const kick = Math.random()
        this.add(
          'water',
          x + dir * 0.29,
          0.074,
          d + 0.09 - Math.random() * 0.81,
          dir * (1.26 + kick * 1.98),
          kick * 3 + 0.65,
          -1,
          Math.random() * 0.072 + 0.019,
          0.18 + kick * 0.26,
          run.inBurst ? sparks[Math.floor(kick * 4)] : splash[Math.floor(kick * 4)],
        )
      }
    }
    for (let i = this.particles.length - 1; i >= 0; --i) {
      const p = this.particles[i]
      const paper = p.kind === 'confetti'
      p.life -= dt
      if (p.life <= 0 || p.y < -0.14 || p.d < d - 14) {
        this.particles[i] = this.particles[this.particles.length - 1]
        this.particles.pop()
        continue
      }
      p.dy -= dt * (paper ? 9.4 : 12.5)
      p.x += dt * p.dx
      p.y += dt * p.dy
      p.d += dt * p.dd
      const delta = p.d - d
      const px = p.x + view.road(delta)
      const size = p.r * Math.min(1, (p.life / p.max) * 1.76)
      if (paper) {
        this.paper.put(
          px,
          p.y,
          -delta,
          size,
          size * 1.9,
          size,
          age + p.life * 10,
          p.life * 8,
          p.life * 6,
          p.tint,
        )
      } else if (p.kind === 'star') {
        this.drops.put(px, p.y, -delta, size * 0.36, size * 1.41, size * 0.33, 0, 0, p.life * 4, p.tint)
        this.drops.put(px, p.y, -delta, size * 1.27, size * 0.33, size * 0.36, 0, 0, p.life * 4, p.tint)
      } else {
        this.drops.put(px, p.y, -delta, size, size * 1.2, size, 0, 0, -p.dx * 0.27, p.tint)
      }
    }
    this.drops.upload()
    this.paper.upload()
  }
}
