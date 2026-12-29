import { beatAt } from './motion'
import { getAnimatedLayerState } from './animate'
import { rotate, type Point } from './geometry'
import { depthScale } from './three'
import { isActive, type Layer } from './store'

/** How the camera sees the composition; zoom is a ratio (1 = 100%). */
export interface Lens { panX: number; panY: number; zoom: number; tilt: number; parallax?: number }

/** The topmost visible camera at time t, or null. */
export function activeCamera(layers: Layer[], t: number): Lens | null {
  const found = layers.findLast((l) => l.type === 'camera' && isActive(l, t))
  if (!found) return null
  const c = getAnimatedLayerState(found, t)
  return { panX: c.panX, panY: c.panY, zoom: (c.zoom / 100) * (c.react ? 1 + (0.15 * beatAt(t) * c.reactAmount) / 100 : 1), tilt: c.tilt, parallax: c.parallax / 100 }
}

/** The camera as one layer sees it. 3D layers with depth move more when near and less when far. */
export function lensFor(camera: Lens, l: Layer, perspective: number): Lens {
  if (!l.threeD || !l.z) return camera
  // above 1 would be true to depth; 1.5 exaggerates it a little. Parallax Strength scales the difference.
  const k = Math.max(0, 1 + (depthScale(perspective, l.z) ** 1.5 - 1) * (camera.parallax ?? 1))
  return { panX: camera.panX * k, panY: camera.panY * k, zoom: camera.zoom ** k, tilt: camera.tilt }
}

export function applyLens(ctx: CanvasRenderingContext2D, c: Lens, width: number, height: number) {
  ctx.translate(width / 2, height / 2)
  ctx.rotate((-c.tilt * Math.PI) / 180)
  ctx.scale(c.zoom, c.zoom)
  ctx.translate(-width / 2 - c.panX, -height / 2 - c.panY)
}

/** Composition point to where it appears in the frame. */
export function project(c: Lens | null, p: Point, width: number, height: number): Point {
  if (!c) return p
  const r = rotate({ x: (p.x - width / 2 - c.panX) * c.zoom, y: (p.y - height / 2 - c.panY) * c.zoom }, -c.tilt)
  return { x: width / 2 + r.x, y: height / 2 + r.y }
}

/** The reverse of project: a point in the frame back to the composition. */
export function unproject(c: Lens | null, p: Point, width: number, height: number): Point {
  if (!c) return p
  const r = rotate({ x: p.x - width / 2, y: p.y - height / 2 }, c.tilt)
  return { x: width / 2 + c.panX + r.x / c.zoom, y: height / 2 + c.panY + r.y / c.zoom }
}
