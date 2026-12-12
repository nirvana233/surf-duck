import { Sculpture, TAU, sin, cos, type XYZ } from './duck-mesh'

export type Patch = (x: number, y: number, rise: number) => XYZ
type Outline = (u: number) => [number, number]

/** Tiny embossed marks, shared between the goggle clasp and surfboard. */
export function badge(
  mesh: Sculpture,
  skin: number,
  put: Patch,
  size: number,
  rise: number,
  color: number,
  relief = 0.009,
) {
  function stamp(segments: number, shape: Outline) {
    mesh.grid(segments, 3, (u, t) => {
      const [x, y] = shape(u)
      const k = size * [0, 0.85, 1, 0.98][Math.round(t * 3)]
      return [put(x * k, y * k, rise + relief * (1 - 2 * t ** 4)), color, 1, 0.58]
    })
  }
  function dot(x: number, y: number, w: number, h: number) {
    mesh.grid(12, 2, (u, t) => {
      const a = TAU * u
      return [
        put(size * (x + w * cos(a) * t), size * (y + h * sin(a) * t), rise + relief * (1 - t * t)),
        color,
        1,
        0.47,
      ]
    })
  }

  switch (skin) {
    case 1: // Sun
      stamp(18, (u) => {
        const a = TAU * u
        const r = Math.round(u * 18) % 2 ? 0.66 : 1.08
        return [cos(a) * r, sin(a) * r]
      })
      break
    case 2: // Heart
      stamp(24, (u) => {
        const a = TAU * u
        return [
          -(sin(a) ** 3),
          0.81 * cos(a) - 0.31 * cos(2 * a) - 0.125 * cos(3 * a) - 0.061 * cos(4 * a) + 0.1,
        ]
      })
      break
    case 4: // Paw
      dot(0, -0.32, 0.62, 0.45)
      dot(-0.68, 0.23, 0.229, 0.286)
      dot(0, 0.56, 0.248, 0.328)
      dot(0.68, 0.23, 0.229, 0.286)
      break
    case 5: {
      // Crown
      const points: [number, number][] = [
        [-0.83, -0.6],
        [0.83, -0.6],
        [1, 0.59],
        [0.44, 0.135],
        [0, 0.844],
        [-0.44, 0.135],
        [-1, 0.59],
      ]
      stamp(points.length, (u) => points[Math.round(u * points.length)])
      break
    }
    default: // Star
      stamp(10, (u) => {
        const a = TAU * (u + 0.25)
        const r = Math.round(u * 10) % 2 ? 0.524 : 1
        return [cos(a) * r, sin(a) * r]
      })
  }
}
