import { getAnimatedLayerState, type Keyframe } from './animate'
import type { Point } from './geometry'
import { useStore, type Layer } from './store'

/** Pairs of consecutive position keyframes (x and y keyed at the same times), with the curve handle's place. */
export function segments(l: Layer) {
  const xs = l.keyframes.x ?? [], ys = l.keyframes.y ?? []
  const at = (k: Keyframe) => ys.find((o) => Math.abs(o.time - k.time) < 0.001)
  return xs.slice(1).flatMap((b, i) => {
    const a = xs[i], ya = at(a), yb = at(b)
    if (!ya || !yb) return []
    const mid = { x: (a.value + b.value) / 2, y: (ya.value + yb.value) / 2 }, [bx, by] = a.bend ?? [0, 0]
    return [{ a, b, from: { x: a.value, y: ya.value }, to: { x: b.value, y: yb.value }, mid, handle: { x: mid.x + bx, y: mid.y + by } }]
  })
}

export function setBend(layerId: string, keyId: string, bend: [number, number]) {
  useStore.setState((s) => ({ layers: s.layers.map((l) => l.id !== layerId ? l
    : { ...l, keyframes: { ...l.keyframes, x: l.keyframes.x!.map((k) => (k.id === keyId ? { ...k, bend } : k)) } }) }))
}

/** Dotted path, keyframe squares and round curve handles. `show` maps scene to screen; `px` is one screen pixel. */
export function drawMotionPath(ctx: CanvasRenderingContext2D, l: Layer, show: (p: Point) => Point, px: number) {
  const list = segments(l)
  if (!list.length) return
  ctx.save()
  ctx.strokeStyle = '#38bdf8'
  ctx.fillStyle = '#38bdf8'
  ctx.lineWidth = 1.5 * px
  for (const s of list) {
    ctx.setLineDash([2 * px, 5 * px])
    ctx.beginPath()
    for (let i = 0; i <= 32; i++) {
      const state = getAnimatedLayerState(l, s.a.time + ((s.b.time - s.a.time) * i) / 32), p = show(state)
      ctx.lineTo(p.x, p.y)
    }
    ctx.stroke()
    ctx.setLineDash([])
    for (const end of [s.from, s.to]) { const p = show(end); ctx.fillRect(p.x - 3.5 * px, p.y - 3.5 * px, 7 * px, 7 * px) }
    const h = show(s.handle)
    ctx.beginPath()
    ctx.arc(h.x, h.y, 5 * px, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}
