import type { Layer } from './store'

export interface Point { x: number; y: number; hx?: number; hy?: number } // hx, hy: outgoing bezier handle, mirrored for incoming
export const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const

export function rotate(p: Point, deg: number): Point {
  const a = (deg * Math.PI) / 180
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) }
}
/** Offset from the layer centre (in layer units) to composition space. */
export function toWorld(l: Layer, x: number, y: number): Point {
  const r = rotate({ x: x * l.scale, y: y * l.scale }, l.rotation)
  return { x: l.x + r.x, y: l.y + r.y }
}
export function contains(l: Layer, p: Point) {
  const d = rotate({ x: p.x - l.x, y: p.y - l.y }, -l.rotation)
  const x = d.x / l.scale, y = d.y / l.scale
  if (l.type === 'circle') return (x / (l.width / 2)) ** 2 + (y / (l.height / 2)) ** 2 <= 1
  return Math.abs(x) <= l.width / 2 && Math.abs(y) <= l.height / 2
}
/** Resize from a corner while the opposite corner stays put. */
export function resize(l: Layer, sx: number, sy: number, p: Point): Partial<Layer> {
  const anchor = toWorld(l, (-sx * l.width) / 2, (-sy * l.height) / 2)
  const d = rotate({ x: p.x - anchor.x, y: p.y - anchor.y }, -l.rotation)
  const width = Math.max(10, (sx * d.x) / l.scale)
  const height = Math.max(10, (sy * d.y) / l.scale)
  const c = rotate({ x: (sx * width * l.scale) / 2, y: (sy * height * l.scale) / 2 }, l.rotation)
  return {
    width, height, x: anchor.x + c.x, y: anchor.y + c.y,
    ...(l.type === 'text' && { fontSize: (l.fontSize * height) / l.height }),
  }
}
