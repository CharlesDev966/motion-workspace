import type { Point } from './geometry'

const MIN_BOX = 40 // keeps a flat underline easy to click
const STEPS = 24 // samples per curved segment

/** The line to draw: the points themselves, or a Catmull-Rom curve through them sampled into short segments. */
export function trace(points: Point[], smooth: boolean): Point[] {
  if (!smooth || points.length < 3) return points
  const out = [points[0]]
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(points.length - 1, i + 2)]
    for (let s = 1; s <= STEPS; s++) {
      const t = s / STEPS
      const at = (p0: number, p1: number, p2: number, p3: number) =>
        0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
      out.push({ x: at(a.x, b.x, c.x, d.x), y: at(a.y, b.y, c.y, d.y) })
    }
  }
  return out
}

/** Layer box for clicked points. Points are stored as fractions of it, so resizing the layer scales the path. */
export function pathBox(points: Point[]) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y)
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2
  const width = Math.max(MIN_BOX, Math.max(...xs) - Math.min(...xs))
  const height = Math.max(MIN_BOX, Math.max(...ys) - Math.min(...ys))
  return { x, y, width, height, points: points.map((p) => ({ x: (p.x - x) / width, y: (p.y - y) / height })) }
}
