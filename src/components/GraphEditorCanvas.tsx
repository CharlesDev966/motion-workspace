import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { cubicBezier, curves, keyedValue, PROPS, type Bezier, type Prop } from '../animate'
import { getAnimatedPropertyValue } from '../utils/expressionEngine'
import { useStore, type KeyRef } from '../store'
import CurvePresets from './CurvePresets'

interface Dot { x: number; y: number; ref: KeyRef }
/** A draggable tangent end. tx, ty: where the curve really puts it; x, y: where it is drawn (kept clear of its node). */
interface Handle extends Dot { tx: number; ty: number; end: 0 | 2; node: Dot; x0: number; w: number; a: number; dv: number; dt: number }

const round = (v: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, v)) * 100) / 100

/** Speed at a segment end as a multiple of the average speed. */
function endSlope([x1, y1, x2, y2]: Bezier, end: 0 | 2) {
  const dx = end ? 1 - x2 : x1, dy = end ? 1 - y2 : y1
  return dx < 0.001 && Math.abs(dy) < 0.001 ? 1 : dy / Math.max(0.01, dx)
}

export default function GraphEditorCanvas({ names }: { names: Record<Prop, string> }) {
  const layer = useStore((s) => s.layers.find((l) => l.id === s.selectedId))
  const duration = useStore((s) => s.duration)
  const selected = useStore((s) => s.selectedKey)
  const extra = useStore((s) => s.extraKeys)
  const [picked, setPicked] = useState<Prop>('x')
  const [speed, setSpeed] = useState(false)
  const [view, setView] = useState({ zoom: 1, pan: 0 })
  const [size, setSize] = useState({ w: 0, h: 0 })
  const canvas = useRef<HTMLCanvasElement>(null)
  const hits = useRef<{ dots: Dot[]; handles: Handle[]; lo: number; hi: number }>({ dots: [], handles: [], lo: 0, hi: 1 })
  const drag = useRef<{ h: Handle; dx: number; dy: number; lo: number; hi: number } | null>(null)

  const props = layer ? PROPS.filter((p) => layer.keyframes[p]?.length || layer.expressions?.[p]?.enabled) : []
  const prop = selected && selected.layerId === layer?.id && props.includes(selected.prop) ? selected.prop : props.includes(picked) ? picked : props[0]
  const keys = (prop && layer?.keyframes[prop]) || []
  const chosen = selected ? [selected, ...extra] : []
  const current = selected && layer?.id === selected.layerId ? layer.keyframes[selected.prop]?.find((k) => k.id === selected.id) : undefined

  useEffect(() => {
    const el = canvas.current!
    const watch = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  useEffect(() => setView({ zoom: 1, pan: 0 }), [prop, speed, layer?.id])

  useEffect(() => {
    const el = canvas.current!, g = el.getContext('2d')!, { w, h } = size, dpr = devicePixelRatio
    el.width = w * dpr; el.height = h * dpr
    g.scale(dpr, dpr)
    g.fillStyle = '#121212'; g.fillRect(0, 0, w, h)
    hits.current = { dots: [], handles: [], lo: 0, hi: 1 }
    g.font = '10px sans-serif'
    g.strokeStyle = '#232323'
    g.beginPath()
    for (let s = 0; s <= duration; s += Math.max(1, Math.ceil(duration / 30))) { const x = (s / duration) * w; g.moveTo(x, 0); g.lineTo(x, h) }
    g.stroke()
    if (!layer || !prop) return

    // collect the curve, one polyline per segment, in (time, value or units per second)
    const lines: [number, number][][] = []
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1], c = a.bezier ?? curves[a.easing], dt = b.time - a.time, dv = b.value - a.value
      lines.push(Array.from({ length: 61 }, (_, n) => {
        const p = n / 60, t = a.time + p * dt
        if (!speed) return [t, keyedValue(layer, prop, t)]
        const lo = Math.max(0.001, p - 0.002), hi = Math.min(0.999, p + 0.002)
        return [t, ((cubicBezier(c, hi) - cubicBezier(c, lo)) / (hi - lo)) * (dv / dt)]
      }))
    }
    const expr = !speed && layer.expressions?.[prop]?.enabled
      ? Array.from({ length: 241 }, (_, n): [number, number] => [(n / 240) * duration, getAnimatedPropertyValue(layer, prop, (n / 240) * duration)]) : []
    const tangents = keys.slice(0, -1).flatMap((a, i) => {
      const b = keys[i + 1], c = a.bezier ?? curves[a.easing], dt = b.time - a.time, dv = b.value - a.value
      return ([0, 2] as const).map((end) => {
        const node = end ? b : a
        const at = speed ? (endSlope(c, end) * dv) / dt : node.value
        return { a, end, dt, dv, node, at, t: a.time + c[end] * dt, v: speed ? at : a.value + c[end + 1] * dv }
      })
    })

    // fit the vertical range to everything drawn; a drag keeps the range it started with
    const all = [...lines.flat(), ...expr].map((p) => p[1]).concat(tangents.flatMap((t) => [t.v, t.at]), keys.length && !speed ? keys.map((k) => k.value) : [0])
    let lo = Math.min(...all), hi = Math.max(...all)
    if (hi - lo < 1e-6) { lo -= 1; hi += 1 }
    const mid = (lo + hi) / 2 + view.pan * (hi - lo), half = (hi - lo) * 0.6 * view.zoom
    ;[lo, hi] = drag.current ? [drag.current.lo, drag.current.hi] : [mid - half, mid + half]
    const X = (t: number) => (t / duration) * w
    const Y = (v: number) => h - ((v - lo) / (hi - lo)) * h

    const stroke = (pts: [number, number][], color: string, width = 1) => {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath()
      pts.forEach(([t, v], n) => (n ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v))))
      g.stroke()
    }
    const unit = speed ? '/s' : ''
    for (const f of [0.08, 0.5, 0.92]) {
      const v = lo + f * (hi - lo)
      stroke([[0, v], [duration, v]], '#2c2c2c')
      g.fillStyle = '#8a8a8a'; g.fillText(`${Number(v.toFixed(Math.abs(hi - lo) < 10 ? 2 : 0))}${unit}`, 4, Y(v) - 3)
    }
    g.setLineDash([4, 3]); stroke(expr, '#a78bfa'); g.setLineDash([])
    lines.forEach((l) => stroke(l, '#38bdf8', 2))

    for (const t of tangents) {
      const node = { x: X(t.node.time), y: Y(t.at), ref: { layerId: layer.id, prop, id: t.node.id } }
      const tx = X(t.t), ty = Y(t.v), gap = Math.min(14, X(t.dt) / 3)
      const x = t.end ? Math.min(tx, node.x - gap) : Math.max(tx, node.x + gap)
      // the handle belongs to the segment's left key, even when it sits by the right one
      hits.current.handles.push({ x, y: ty, tx, ty, end: t.end, node, ref: { layerId: layer.id, prop, id: t.a.id }, x0: X(t.a.time), w: X(t.dt), a: t.a.value, dv: t.dv, dt: t.dt })
      g.strokeStyle = '#fbbf24'; g.lineWidth = 1; g.beginPath(); g.moveTo(node.x, node.y); g.lineTo(x, ty); g.stroke()
      g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(x, ty, 4, 0, 7); g.fill()
      hits.current.dots.push(node)
    }
    if (keys.length === 1) hits.current.dots.push({ x: X(keys[0].time), y: Y(speed ? 0 : keys[0].value), ref: { layerId: layer.id, prop, id: keys[0].id } })
    for (const d of hits.current.dots) {
      g.fillStyle = chosen.some((k) => k.id === d.ref.id) ? '#fff' : '#a3a3a3'
      g.beginPath(); g.moveTo(d.x, d.y - 6); g.lineTo(d.x + 6, d.y); g.lineTo(d.x, d.y + 6); g.lineTo(d.x - 6, d.y); g.fill()
    }
    hits.current.lo = lo; hits.current.hi = hi
  })

  const point = (e: PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    const p = point(e), near = (d: Dot) => Math.hypot(d.x - p.x, d.y - p.y) < 9
    const h = hits.current.handles.find(near)
    const dot = h ? undefined : hits.current.dots.find(near)
    if (dot) return useStore.getState().selectKey(dot.ref, e.shiftKey)
    if (!h || layer?.locked) return
    if (!chosen.some((k) => k.id === h.ref.id)) useStore.getState().selectKey(h.ref)
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { h, dx: p.x - h.tx, dy: p.y - h.ty, lo: hits.current.lo, hi: hits.current.hi }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d || !prop) return
    const { h, lo, hi } = d, p = point(e)
    const key = keys.find((k) => k.id === h.ref.id)
    if (!key) return
    const next: Bezier = [...(key.bezier ?? curves[key.easing])]
    let x = round((p.x - d.dx - h.x0) / h.w, speed ? 0.01 : 0, speed ? 0.99 : 1)
    if (e.shiftKey) x = round(Math.round(x * 20) / 20, speed ? 0.01 : 0, speed ? 0.99 : 1)
    const v = lo + (1 - (p.y - d.dy) / size.h) * (hi - lo)
    let y = next[h.end + 1]
    // Shift flattens the tangent; a segment with no change in value has no vertical shape
    if (e.shiftKey) y = h.end ? 1 : 0
    else if (Math.abs(h.dv) > 1e-6) {
      const run = h.end ? 1 - x : x, rise = (v * h.dt * run) / h.dv
      y = speed ? (h.end ? 1 - rise : rise) : (v - h.a) / h.dv
    }
    next[h.end] = x
    next[h.end + 1] = round(y, -1, 2)
    useStore.getState().setCurves([h.ref], next)
  }
  const end = () => {
    if (!drag.current) return
    drag.current = null
    setView((v) => ({ ...v })) // refit
  }

  const pill = 'rounded border border-[#2a2a2a] px-1.5 leading-5 hover:bg-[#2a2a2a] aria-pressed:border-sky-500 aria-pressed:text-sky-300'
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[240px_minmax(0,1fr)] pr-3">
      <div className="flex min-h-0 flex-col gap-1 p-1.5 text-[11px]">
        <div className="flex gap-1">
          <button className={pill} aria-pressed={!speed} onClick={() => setSpeed(false)}>Value</button>
          <button className={pill} aria-pressed={speed} onClick={() => setSpeed(true)}>Speed</button>
          <button className={`${pill} ml-auto`} title="Fit the curve vertically. Scroll to zoom, Alt+scroll to pan." onClick={() => setView({ zoom: 1, pan: 0 })}>Fit Graph to View</button>
        </div>
        <div className="flex min-h-0 flex-wrap content-start gap-1 overflow-y-auto">
          {props.map((p) => <button key={p} className={pill} aria-pressed={p === prop} onClick={() => { setPicked(p); useStore.getState().selectKey(null) }}>{names[p]}</button>)}
          {!props.length && <p className="text-neutral-500">Select a layer and turn on a stopwatch to see its curve.</p>}
          {keys.length === 1 && <p className="text-neutral-500">Add a second keyframe to shape a curve.</p>}
        </div>
      </div>
      <div className="flex min-h-0 min-w-0 flex-col">
        <CurvePresets refs={layer?.locked ? [] : chosen} curve={current && (current.bezier ?? curves[current.easing])} className="h-6 shrink-0 items-center overflow-x-auto" />
        <div className="relative min-h-0 flex-1">
          <canvas ref={canvas} aria-label={`${speed ? 'Speed' : 'Value'} graph`} className="absolute inset-0 h-full w-full touch-none"
            onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
            onWheel={(e) => setView((v) => e.altKey ? { ...v, pan: v.pan - Math.sign(e.deltaY) * 0.1 * v.zoom } : { ...v, zoom: Math.min(8, Math.max(0.2, v.zoom * (e.deltaY > 0 ? 1.15 : 0.87))) })} />
        </div>
      </div>
    </div>
  )
}
