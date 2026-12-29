import type { Layer } from './store'

export interface Guide { axis: 'x' | 'y'; at: number; center: boolean }

/** Snap a dragged layer's edges or centre (world space) to the composition's edges and centre lines. */
export function snap(l: Layer, width: number, height: number, threshold: number) {
  const a = (l.rotation * Math.PI) / 180
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a))
  const w = (l.width * l.scale) / 2, h = (l.height * l.scale) / 2
  // half size of the upright box around the rotated layer
  const half = l.type === 'circle'
    ? { x: Math.hypot(w * c, h * s), y: Math.hypot(w * s, h * c) }
    : { x: w * c + h * s, y: w * s + h * c }
  const out = { x: l.x, y: l.y, guides: [] as Guide[] }
  for (const [axis, size] of [['x', width], ['y', height]] as const) {
    let best: { shift: number; at: number; center: boolean } | null = null
    // centre first, so it wins a tie
    for (const at of [size / 2, 0, size])
      for (const offset of [0, -half[axis], half[axis]]) {
        const shift = at - (l[axis] + offset)
        if (Math.abs(shift) <= threshold && (!best || Math.abs(shift) < Math.abs(best.shift)))
          best = { shift, at, center: at === size / 2 }
      }
    if (best) {
      out[axis] += best.shift
      out.guides.push({ axis, at: best.at, center: best.center })
    }
  }
  return out
}
