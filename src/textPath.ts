import { trace } from './path'
import { toWorld, type Point } from './geometry'
import { toLocalPoint, worldState } from './transform'
import type { Layer } from './store'

/** The line a text layer's baseline follows, in that layer's own units. */
export interface Route { points: Point[]; closed: boolean; centred: boolean }

const RING_STEPS = 180

export function routeFor(l: Layer, layers: Layer[], time: number): Route | null {
  if (l.type !== 'text' || !l.textPath) return null
  if (l.textPath === 'circle') {
    // clockwise from the top reads outside the ring; flipped, counter-clockwise from the bottom reads inside it
    const points = Array.from({ length: RING_STEPS + 1 }, (_, i) => {
      const turn = (i / RING_STEPS - 0.5) * Math.PI * 2 // half way round is where the text is centred
      const a = l.pathFlip ? Math.PI / 2 - turn : turn - Math.PI / 2
      return { x: Math.cos(a) * l.pathRadius, y: Math.sin(a) * l.pathRadius }
    })
    return { points, closed: true, centred: true }
  }
  const path = layers.find((o) => o.id === l.textPath && o.type === 'path')
  if (!path || path.points.length < 2) return null
  const from = worldState(path, layers, time)
  // measured from where the text layer rests, so its wiggle and beat pulse still move the words
  const self = layers.find((o) => o.id === l.id)
  const rest = self ? worldState(self, layers, time, false) : l
  const line = trace(path.points.map((p) => ({ x: p.x * from.width, y: p.y * from.height, hx: (p.hx ?? 0) * from.width, hy: (p.hy ?? 0) * from.height })), path.smooth, path.closed)
  const points = line.map((p) => toLocalPoint(toWorld(from, p.x, p.y), rest))
  return { points: l.pathFlip ? points.reverse() : points, closed: path.closed && path.points.length > 2, centred: false }
}

/** A layer with its text route worked out, ready to draw. */
export function follow(state: Layer, layers: Layer[], time: number): Layer {
  const along = routeFor(state, layers, time)
  return along ? { ...state, along } : state
}

/** Position and direction by distance. `place` returns null past the ends of an open line. */
export function measureRoute({ points, closed }: Route) {
  const at = [0]
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  const length = at[at.length - 1]
  const place = (s: number) => {
    if (!length) return null
    if (closed) s = ((s % length) + length) % length
    else if (s < 0 || s > length) return null
    let lo = 1, hi = at.length - 1
    while (lo < hi) { const mid = (lo + hi) >> 1; if (at[mid] < s) lo = mid + 1; else hi = mid }
    const a = points[lo - 1], b = points[lo], f = (s - at[lo - 1]) / (at[lo] - at[lo - 1] || 1)
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: Math.atan2(b.y - a.y, b.x - a.x) }
  }
  return { length, place }
}

/** The box around a route, padded by the height of the letters. */
export function routeBox({ points }: Route, pad: number) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y)
  const left = Math.min(...xs) - pad, right = Math.max(...xs) + pad, top = Math.min(...ys) - pad, bottom = Math.max(...ys) + pad
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top, reachX: Math.max(-left, right), reachY: Math.max(-top, bottom) }
}
