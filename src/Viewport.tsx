import { useEffect, useRef, type PointerEvent } from 'react'
import { COMP, isActive, useStore, type Layer } from './store'
import { getAnimatedLayerState } from './animate'
import { renderCanvas } from './render'
import { CORNERS, contains, resize, rotate, toWorld, type Point } from './geometry'

type Drag =
  | { mode: 'move'; layer: Layer; start: Point }
  | { mode: 'resize'; layer: Layer; sx: number; sy: number }
  | { mode: 'rotate'; layer: Layer; startAngle: number }

const angle = (l: Layer, p: Point) => (Math.atan2(p.y - l.y, p.x - l.x) * 180) / Math.PI
const knob = (l: Layer, unit: number) => toWorld(l, 0, -l.height / 2 - (36 * unit) / l.scale)

export default function Viewport() {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<Drag | null>(null)
  /** composition pixels per screen pixel */
  const unit = () => COMP.width / (canvas.current!.getBoundingClientRect().width || COMP.width)

  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext('2d')!
    const draw = () => {
      const { layers, selectedId, currentTime, previewScale } = useStore.getState()
      // resizing clears a canvas, so only do it when the preview quality changes
      if (el.width !== COMP.width * previewScale) {
        el.width = COMP.width * previewScale
        el.height = COMP.height * previewScale
      }
      renderCanvas(ctx, layers, currentTime, undefined, previewScale)
      const found = layers.find((v) => v.id === selectedId)
      const l = found && getAnimatedLayerState(found, currentTime)
      if (!l || !isActive(l, currentTime)) return
      const u = unit()
      const pts = CORNERS.map(([x, y]) => toWorld(l, (x * l.width) / 2, (y * l.height) / 2))
      ctx.strokeStyle = l.locked ? '#888' : '#3ea6ff'
      ctx.fillStyle = '#fff'
      ctx.lineWidth = 1.5 * u
      ctx.beginPath()
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.closePath()
      ctx.stroke()
      if (l.locked) return
      const top = toWorld(l, 0, -l.height / 2), k = knob(l, u)
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(k.x, k.y); ctx.stroke()
      for (const p of pts) {
        ctx.fillRect(p.x - 5 * u, p.y - 5 * u, 10 * u, 10 * u)
        ctx.strokeRect(p.x - 5 * u, p.y - 5 * u, 10 * u, 10 * u)
      }
      ctx.beginPath(); ctx.arc(k.x, k.y, 6 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    }
    // Fit the 16:9 composition inside the available space
    const fit = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const s = Math.min(width / COMP.width, height / COMP.height)
      el.style.width = `${COMP.width * s}px`
      el.style.height = `${COMP.height * s}px`
      draw()
    })
    fit.observe(box.current!)
    const unsubscribe = useStore.subscribe(draw) // redraws without React re-renders
    return () => { fit.disconnect(); unsubscribe() }
  }, [])

  const point = (e: PointerEvent): Point => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) * unit(), y: (e.clientY - r.top) * unit() }
  }

  /** What would a press at p start on the selected layer? */
  const handleAt = (p: Point): Drag | null => {
    const { layers, selectedId, currentTime } = useStore.getState()
    const found = layers.find((v) => v.id === selectedId)
    const l = found && getAnimatedLayerState(found, currentTime)
    if (!l || l.locked || !isActive(l, currentTime)) return null
    const u = unit(), near = (q: Point, r: number) => Math.hypot(p.x - q.x, p.y - q.y) <= r * u
    const spin: Drag = { mode: 'rotate', layer: l, startAngle: angle(l, p) }
    if (near(knob(l, u), 12)) return spin
    for (const [sx, sy] of CORNERS) {
      const q = toWorld(l, (sx * l.width) / 2, (sy * l.height) / 2)
      if (near(q, 10)) return { mode: 'resize', layer: l, sx, sy }
      if (near(q, 30) && !contains(l, p)) return spin // just outside a corner
    }
    return null
  }

  const down = (e: PointerEvent) => {
    useStore.getState().setPlaying(false)
    const p = point(e)
    let next = handleAt(p)
    if (!next) {
      const { layers, select, currentTime } = useStore.getState()
      const hit = layers.map((l) => getAnimatedLayerState(l, currentTime)).reverse().find((l) => isActive(l, currentTime) && !l.locked && contains(l, p))
      select(hit?.id ?? null)
      if (hit) next = { mode: 'move', layer: hit, start: p }
    }
    drag.current = next
    canvas.current!.setPointerCapture(e.pointerId)
  }

  const moveTo = (e: PointerEvent) => {
    const p = point(e), d = drag.current
    if (!d) {
      const mode = handleAt(p)?.mode
      canvas.current!.style.cursor = mode === 'resize' ? 'nwse-resize' : mode === 'rotate' ? 'grab' : 'default'
      return
    }
    const l = d.layer
    let patch: Partial<Layer>
    if (d.mode === 'move') patch = { x: l.x + p.x - d.start.x, y: l.y + p.y - d.start.y }
    else if (d.mode === 'resize') patch = resize(l, d.sx, d.sy, p)
    else {
      const r = l.rotation + angle(l, p) - d.startAngle
      patch = { rotation: e.shiftKey ? Math.round(r / 15) * 15 : r }
    }
    useStore.getState().update(l.id, patch)
  }

  const end = () => { drag.current = null }

  return (
    <main className="min-h-0 min-w-0 bg-[#121212] p-4">
      <div ref={box} className="relative h-full w-full overflow-hidden">
        <canvas ref={canvas}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 touch-none ring-1 ring-[#2a2a2a]"
          onPointerDown={down} onPointerMove={moveTo} onPointerUp={end} onPointerCancel={end} />
      </div>
    </main>
  )
}
