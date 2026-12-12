import { BufferGeometry, Float32BufferAttribute, ShaderMaterial, Vector3 } from 'three'

export const { cos, sin, PI, sqrt } = Math
export const TAU = 2 * PI
export type XYZ = [number, number, number]
export type Section = [x: number, y: number, z: number, width: number, depth: number]
export type Surface = (u: number, v: number) => Paint
export type Paint = [p: XYZ, color: number, occlusion?: number, gloss?: number, ribbon?: number]

/** Interpolate packed sRGB swatches in the same space as the painted gradients. */
export function blend(a: number, b: number, f: number): number {
  const c = Math.min(1, Math.max(0, f))
  const rgb = (shift: number) => Math.round(((a >> shift) & 255) * (1 - c) + ((b >> shift) & 255) * c)
  return (rgb(16) << 16) + (rgb(8) << 8) + rgb(0)
}

/**
 * Assemble connected strips directly into one indexed geometry per animated part.
 * u runs around a cross section, v along it. Most strips share their first / last
 * column so Three can average the normals across the seam.
 */
export class Sculpture {
  private positions: number[] = []
  private colors: number[] = []
  private finishes: number[] = []
  private indices: number[] = []

  grid(w: number, h: number, sample: Surface, loop = true, loopV = false, flip = false) {
    const offset = this.positions.length / 3
    const stride = loop ? w : w + 1
    const rows = loopV ? h : h + 1
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < stride; i++) {
        const [p, color, occlusion = 1, gloss = 0.4, ribbon = 0] = sample(i / w, j / h)
        this.positions.push(...p)
        this.colors.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255)
        this.finishes.push(occlusion, gloss, ribbon)
        if (i === w || j === h) continue
        const a = offset + stride * j
        const b = offset + stride * ((j + 1) % rows)
        const l = flip ? (i + 1) % stride : i
        const r = flip ? i : (i + 1) % stride
        this.indices.push(a + l, a + r, b + l, b + l, a + r, b + r)
      }
    }
  }

  ball(origin: XYZ, size: XYZ, color: number, gloss = 0.5, u = 16, v = 10) {
    this.grid(u, v, (f, t) => {
      const [x, y, z] = sphere(f, t)
      return [
        [origin[0] + size[0] * x, origin[1] + size[1] * y, origin[2] + size[2] * z],
        color,
        1,
        gloss,
      ]
    })
  }

  /** Loft an elliptical cross section along a curved rail. */
  loft(
    stations: Section[],
    widthAxis: XYZ,
    color: number,
    gloss = 0.42,
    sides = 16,
    paint?: (p: XYZ, t: number, a: number) => Paint,
  ) {
    const axis = new Vector3(...widthAxis)
    const frames = stations.map((_, i) => {
      const a = stations[Math.max(i - 1, 0)]
      const b = stations[Math.min(i + 1, stations.length - 1)]
      const tangent = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      const depth = tangent.clone().cross(axis).normalize()
      const width = depth.clone().cross(tangent)
      return [width, depth]
    })
    this.grid(sides, stations.length - 1, (f, t) => {
      const j = Math.round(t * (stations.length - 1))
      const [x, y, z, w, d] = stations[j]
      const [a, b] = frames[j]
      const s = cos(f * TAU) * w,
        r = sin(f * TAU) * d
      const p: XYZ = [x + a.x * s + b.x * r, y + a.y * s + b.y * r, z + a.z * s + b.z * r]
      return paint ? paint(p, t, f * TAU) : [p, color, 1, gloss]
    })
  }

  geometry() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('paint', new Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('finish', new Float32BufferAttribute(this.finishes, 3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    return geo
  }
}

export function sphere(u: number, v: number): XYZ {
  const a = u * TAU,
    b = (v - 0.5) * PI
  return [sin(a) * cos(b), sin(b), cos(a) * cos(b)]
}

/**
 * A single mobile-friendly toy shader for every part. Painted contact shadow,
 * soft sky light and warm bounce are intentional, including with no shadow map.
 * Negative gloss keeps tiny eye reflections brilliant from every angle.
 */
export function toyMaterial() {
  return new ShaderMaterial({
    uniforms: {
      wave: { value: 0 },
      thrust: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 paint;
      attribute vec3 finish;
      varying vec3 vPaint;
      varying vec2 vSurface;
      varying vec3 vNormal;
      varying vec3 vView;
      uniform float wave, thrust;
      void main() {
        vec3 p = position;
        vec3 n = normal;
        float t = abs(finish.z);
        if (t > 0.0) {
          float phi = wave - 5.0*t + sign(finish.z)*0.7;
          p.y += t * (0.047*sin(phi) + thrust*0.11);
          p.x += t * 0.037*cos(phi*0.72);
          n.z -= n.y * (0.047*sin(phi) + thrust*0.11 - t*0.235*cos(phi)) * 1.35;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vView = -mv.xyz;
        vNormal = normalMatrix * n;
        vPaint = paint;
        vSurface = finish.xy;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vPaint;
      varying vec2 vSurface;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = isOrthographic ? vec3(0.,0.,1.) : normalize(vView);
        vec3 sun = mat3(viewMatrix) * normalize(vec3(-6., 10., 5.));
        vec3 light = normalize(vec3(-.49,.74,.61) + .48 * sun);
        vec3 rim = normalize(vec3(.8,.6,-.43) + .42 * mat3(viewMatrix) * vec3(.4,.6,-.7));
        float sky = dot(n, mat3(viewMatrix)[1]) * .5 + .5;
        float shade = .80 * smoothstep(-.6, .96, dot(n, light)) + .20 * sky;
        float back = smoothstep(.14, 1., dot(n, rim));
        float edge = pow(1. - clamp(dot(v,n), 0., 1.), 2.3);
        float shine = max(vSurface.y, 0.);
        float warm = max(0., vPaint.r-vPaint.b);
        vec3 fill = vPaint * mix(vec3(.681,.602,.65), vec3(1.04,1.025,1.04), shade);
        fill += warm * (1.-shade) * vec3(.29, -.032, -.061);
        fill += back * (vec3(.12, .15, .15) * vPaint + vec3(.03,.04,.06));
        vec3 halfAngle = normalize(v+light);
        vec3 halfRim = normalize(v+rim);
        float spot = clamp(dot(n,halfAngle),0.,1.);
        float glint = clamp(dot(n,halfRim),0.,1.);
        float spec = .12*pow(spot, 16.) + .13*pow(spot, 55.) + .5*pow(spot, 235.) + .42*pow(glint, 96.);
        fill += vec3(1.,.99,.95)*spec*shine;
        fill += edge * (.16 + .38*back + .21*shade) * (.13 + min(.87,shine*2.)) * vec3(1.,.99,.96);
        fill += vec3(.05,.09,.105) * edge * (1. - sky);
        if (vSurface.y < 0.) fill = vPaint;
        fill *= 1. - (1.-vSurface.x) * vec3(1.-.27*warm, 1., 1.);
        gl_FragColor = sRGBTransferEOTF(vec4(clamp(fill, 0., 1.), 1.));
        #include <colorspace_fragment>
      }
    `,
  })
}
