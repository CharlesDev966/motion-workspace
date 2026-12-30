import { create } from 'zustand'
import { toWorld, CORNERS } from '../geometry'
import { worldState, isDescendant } from '../transform'
import { activeCamera, lensFor } from '../camera'
import { is3D } from '../three'
import { isActive, useStore, type Layer } from '../store'

/** Editor-only view settings. Nothing here is read by renderCanvas, so exports never show it. */
export const useView = create(() => ({ snap: true, safe: false, thirds: false, cross: false }))

export interface Box { left: number; right: number; top: number; bottom: number }
export interface Guide { axis: 'x' | 'y'; at: number; from: number; to: number; marks: number[] }

/** Upright bounds of a layer that is already in world space. */
export function boxOf(l: Layer): Box {
  if (l.type === 'circle') {
    const a = (l.rotation * Math.PI) / 180, w = (l.width * l.scale) / 2, h = (l.height * l.scale) / 2
    const x = Math.hypot(w * Math.cos(a), h * Math.sin(a)), y = Math.hypot(w * Math.sin(a), h * Math.cos(a))
    return { left: l.x - x, right: l.x + x, top: l.y - y, bottom: l.y + y }
  }
  return union(CORNERS.map(([x, y]) => {
    const p = toWorld(l, (x * l.width) / 2, (y * l.height) / 2)
    return { left: p.x, right: p.x, top: p.y, bottom: p.y }
  }))
}
export const union = (b: Box[]): Box => ({
  left: Math.min(...b.map((v) => v.left)), right: Math.max(...b.map((v) => v.right)),
  top: Math.min(...b.map((v) => v.top)), bottom: Math.max(...b.map((v) => v.bottom)),
})

/** Layers that sit flat on the canvas, so their bounds are the ones on screen. */
export function isFlat(l: Layer) {
  const { layers, currentTime, perspective } = useStore.getState()
  const camera = activeCamera(layers, currentTime)
  return l.type !== 'camera' && l.type !== 'adjustment' && !is3D(l) && !(camera && lensFor(camera, l, perspective))
}

/** Other visible layers the dragged one can snap to (its own children move with it). */
export function siblingBoxes(id: string) {
  const { layers, currentTime } = useStore.getState()
  return layers.filter((l) => !isDescendant(layers, l.id, id))
    .map((l) => worldState(l, layers, currentTime))
    .filter((l) => isActive(l, currentTime) && !l.backdrop && isFlat(l))
    .map(boxOf)
}

const EDGES = { x: ['left', 'right', 'top', 'bottom'], y: ['top', 'bottom', 'left', 'right'] } as const
const points = (b: Box, axis: 'x' | 'y') => {
  const [lo, hi] = EDGES[axis]
  return [b[lo], (b[lo] + b[hi]) / 2, b[hi]]
}

/** How far to nudge `box` so it lines up, and the guides to show for it. `lock` skips a constrained axis. */
export function snap(box: Box, others: Box[], width: number, height: number, threshold: number, lock?: 'x' | 'y') {
  const shift = { x: 0, y: 0 }, guides: Guide[] = []
  const comp: Box = { left: 0, right: width, top: 0, bottom: height }
  for (const axis of ['x', 'y'] as const) {
    if (axis === lock) continue
    const size = axis === 'x' ? width : height
    // composition first so it wins a tie; 5/95% and 10/90% are the safe margins
    const targets = [
      ...[0.5, 0, 1, 0.05, 0.95, 0.1, 0.9].map((f) => ({ at: size * f, box: comp })),
      ...others.flatMap((b) => points(b, axis).map((at) => ({ at, box: b }))),
    ]
    let best: number | null = null
    for (const t of targets)
      for (const p of points(box, axis))
        if (Math.abs(t.at - p) <= threshold && (best === null || Math.abs(t.at - p) < Math.abs(best))) best = t.at - p
    if (best !== null) shift[axis] = best
  }
  const moved: Box = { left: box.left + shift.x, right: box.right + shift.x, top: box.top + shift.y, bottom: box.bottom + shift.y }
  for (const axis of ['x', 'y'] as const) {
    if (axis === lock) continue
    const size = axis === 'x' ? width : height, [, , lo, hi] = EDGES[axis]
    const all = [...[0.5, 0, 1, 0.05, 0.95, 0.1, 0.9].map((f) => ({ at: size * f, box: comp })),
      ...others.flatMap((b) => points(b, axis).map((at) => ({ at, box: b })))]
    for (const at of points(moved, axis)) {
      const hits = all.filter((t) => Math.abs(t.at - at) < 0.5)
      if (!hits.length) continue
      const marks = [moved, ...hits.map((t) => t.box)].flatMap((b) => [b[lo], b[hi]])
      guides.push({ axis, at, from: Math.min(...marks), to: Math.max(...marks), marks })
    }
  }
  return { dx: shift.x, dy: shift.y, guides }
}

/** u = composition pixels per screen pixel. */
export function drawGuides(ctx: CanvasRenderingContext2D, guides: Guide[], width: number, height: number, u: number) {
  ctx.save()
  ctx.strokeStyle = '#ff2e93'
  ctx.lineWidth = u
  ctx.beginPath()
  for (const g of guides) {
    // keep lines on the canvas when they sit exactly on its edge
    const at = Math.min((g.axis === 'x' ? width : height) - u / 2, Math.max(u / 2, g.at))
    const line = (a: number, b: number, c: number, d: number) => {
      if (g.axis === 'x') { ctx.moveTo(a, b); ctx.lineTo(c, d) } else { ctx.moveTo(b, a); ctx.lineTo(d, c) }
    }
    line(at, g.from, at, g.to)
    for (const m of g.marks) { line(at - 3 * u, m - 3 * u, at + 3 * u, m + 3 * u); line(at + 3 * u, m - 3 * u, at - 3 * u, m + 3 * u) }
  }
  ctx.stroke()
  ctx.restore()
}

export function drawOverlays(ctx: CanvasRenderingContext2D, width: number, height: number, u: number) {
  const { safe, thirds, cross } = useView.getState()
  ctx.save()
  ctx.lineWidth = u
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.font = `${11 * u}px sans-serif`
  if (safe) for (const [f, label] of [[0.05, 'Action safe 90%'], [0.1, 'Title safe 80%']] as const) {
    ctx.strokeRect(width * f, height * f, width * (1 - 2 * f), height * (1 - 2 * f))
    ctx.fillText(label, width * f + 4 * u, height * f + 13 * u)
  }
  ctx.beginPath()
  if (thirds) for (const f of [1 / 3, 2 / 3]) {
    ctx.moveTo(width * f, 0); ctx.lineTo(width * f, height)
    ctx.moveTo(0, height * f); ctx.lineTo(width, height * f)
  }
  if (cross) {
    ctx.moveTo(width / 2 - 20 * u, height / 2); ctx.lineTo(width / 2 + 20 * u, height / 2)
    ctx.moveTo(width / 2, height / 2 - 20 * u); ctx.lineTo(width / 2, height / 2 + 20 * u)
  }
  ctx.stroke()
  ctx.restore()
}
