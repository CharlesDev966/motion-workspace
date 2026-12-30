import MotionSketch from './MotionSketch'
import { drawSketchTrail, startSketch, useSketch } from './utils/motionSketch'
import { drawMotionPath, segments, setBend } from './motionPath'
import { useEffect, useRef, type PointerEvent } from 'react'
import { isActive, useStore, type Layer } from './store'
import { parentFrame, toLocalPoint, worldState } from './transform'
import { renderCanvas } from './render'
import ViewBar from './ViewBar'
import { boxOf, drawGuides, drawOverlays, siblingBoxes, snap, useView, type Guide } from './utils/canvasSnapping'
import { corners3D, depthScale, inQuad, is3D } from './three'
import { wiggleOffset } from './wiggle'
import { activeCamera, lensFor, project, unproject } from './camera'
import { trace } from './path'
import { routeFor, measureRoute } from './textPath'
import { heading, keyedValue } from './animate'
import { getAnimatedPropertyValue } from './utils/expressionEngine'
import { CORNERS, contains, resize, rotate, toWorld, type Point } from './geometry'

type Drag =
  | { mode: 'move'; layer: Layer; start: Point }
  | { mode: 'resize'; layer: Layer; sx: number; sy: number }
  | { mode: 'rotate'; layer: Layer; startAngle: number }

const angle = (l: Layer, p: Point) => (Math.atan2(p.y - l.y, p.x - l.x) * 180) / Math.PI
const knob = (l: Layer, unit: number) => toWorld(l, 0, -l.height / 2 - (36 * unit) / l.scale)

/** For text on a path: is p on the words' line? Null for every other layer. */
function onRoute(l: Layer, p: Point) {
  const { layers, currentTime } = useStore.getState()
  const route = routeFor(l, layers, currentTime)
  if (!route) return null
  const { length, place } = measureRoute(route), reach = l.fontSize * l.scale
  for (let s = 0; s <= length; s += l.fontSize / 3) {
    const q = place(Math.min(s, length - 0.001))
    if (q) { const w = toWorld(l, q.x, q.y); if (Math.hypot(p.x - w.x, p.y - w.y) <= reach) return true }
  }
  return false
}

/** The camera as this layer sees it right now. */
function lensOf(l: Layer) {
  const { layers, currentTime, perspective } = useStore.getState()
  const camera = activeCamera(layers, currentTime)
  return camera && lensFor(camera, l, perspective)
}
/** A canvas position in the space the layer is positioned in, undoing the camera. */
function inScene(l: Layer, p: Point) {
  const { width, height } = useStore.getState()
  return unproject(lensOf(l), p, width, height)
}

export default function Viewport() {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<Drag | null>(null)
  const drawing = useStore((s) => !!s.drawing)
  const guides = useRef<Guide[]>([])
  const pulling = useRef<{ index: number; start: Point } | null>(null)
  const bending = useRef<{ layer: string; key: string; mid: Point } | null>(null)
  const redraw = useRef(() => {})
  const hover = useRef<Point | null>(null) // pointer, while drawing a path
  /** composition pixels per screen pixel */
  const unit = () => {
    const { width } = useStore.getState()
    return width / (canvas.current!.getBoundingClientRect().width || width)
  }

  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext('2d')!
    const draw = () => {
      const { layers, selectedId, currentTime, previewScale, motionBlur, draft, perspective, width, height } = useStore.getState()
      // fit the composition inside the available space
      const fitScale = Math.min(box.current!.clientWidth / width, box.current!.clientHeight / height)
      el.style.width = `${width * fitScale}px`
      el.style.height = `${height * fitScale}px`
      // resizing clears a canvas, so only do it when the preview quality changes
      if (el.width !== width * previewScale || el.height !== height * previewScale) {
        el.width = width * previewScale
        el.height = height * previewScale
      }
      renderCanvas(ctx, layers, currentTime, undefined, previewScale, motionBlur && previewScale === 1, draft, perspective)
      const picked = layers.find((l) => l.id === selectedId)
      if (picked && !picked.parentId && !picked.threeD && !useStore.getState().isPlaying) {
        const camera = activeCamera(layers, currentTime)
        ctx.save()
        ctx.setTransform(previewScale, 0, 0, previewScale, 0, 0)
        drawMotionPath(ctx, picked, (p) => project(camera, p, width, height), width / (el.getBoundingClientRect().width || width))
        ctx.restore()
      }
      drawOverlays(ctx, width, height, unit())
      drawGuides(ctx, guides.current, width, height, unit())
      const { picked: extra } = useStore.getState()
      for (const other of layers) {
        if (!extra.has(other.id) || other.id === selectedId || !isActive(other, currentTime)) continue
        const b = boxOf(worldState(other, layers, currentTime))
        ctx.save()
        ctx.strokeStyle = '#3ea6ff'
        ctx.lineWidth = unit()
        ctx.setLineDash([4 * unit(), 4 * unit()])
        ctx.strokeRect(b.left, b.top, b.right - b.left, b.bottom - b.top)
        ctx.restore()
      }
      const { drawing } = useStore.getState()
      if (drawing) {
        const camera = activeCamera(layers, currentTime), u = unit()
        const placed = drawing.map((p) => project(camera, p, width, height))
        const anchors = drawing.map((p, i) => {
          const h = project(camera, { x: p.x + (p.hx ?? 0), y: p.y + (p.hy ?? 0) }, width, height)
          return { ...placed[i], hx: h.x - placed[i].x, hy: h.y - placed[i].y }
        })
        const line = hover.current && anchors.length ? [...anchors, hover.current] : anchors
        ctx.strokeStyle = '#3ea6ff'
        ctx.fillStyle = '#fff'
        ctx.lineWidth = 2 * u
        ctx.beginPath()
        trace(line, false).forEach((p) => ctx.lineTo(p.x, p.y))
        ctx.stroke()
        for (const a of anchors) if (a.hx || a.hy) {
          ctx.beginPath(); ctx.moveTo(a.x - a.hx, a.y - a.hy); ctx.lineTo(a.x + a.hx, a.y + a.hy); ctx.stroke()
          for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(a.x + s * a.hx, a.y + s * a.hy, 2.5 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
        }
        for (const p of placed) { ctx.beginPath(); ctx.arc(p.x, p.y, 4 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
        return
      }
      const found = layers.find((v) => v.id === selectedId)
      const l = found && worldState(found, layers, currentTime)
      if (!l || l.type === 'adjustment' || l.type === 'camera' || !isActive(l, currentTime)) return
      const u = unit()
      const lens = lensOf(l), zoom = lens?.zoom ?? 1
      const show = (p: Point) => project(lens, p, width, height)
      const tilted = is3D(l)
      const route = routeFor(l, layers, currentTime)
      if (route && !tilted) { // show the line the words sit on instead of a box they don't fill
        ctx.strokeStyle = l.locked ? '#888' : '#3ea6ff'
        ctx.lineWidth = 1.5 * u
        ctx.setLineDash([6 * u, 5 * u])
        ctx.beginPath()
        for (const q of route.points.map((q) => show(toWorld(l, q.x, q.y)))) ctx.lineTo(q.x, q.y)
        ctx.stroke()
        ctx.setLineDash([])
        return
      }
      const pts = (tilted ? corners3D(l, width, height, perspective) : CORNERS.map(([x, y]) => toWorld(l, (x * l.width) / 2, (y * l.height) / 2))).map(show)
      ctx.strokeStyle = l.locked ? '#888' : '#3ea6ff'
      ctx.fillStyle = '#fff'
      ctx.lineWidth = 1.5 * u
      ctx.beginPath()
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.closePath()
      ctx.stroke()
      if (l.locked || tilted) return // tilted layers are edited in Properties
      const top = show(toWorld(l, 0, -l.height / 2)), k = show(knob(l, u / zoom))
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(k.x, k.y); ctx.stroke()
      for (const p of pts) {
        ctx.fillRect(p.x - 5 * u, p.y - 5 * u, 10 * u, 10 * u)
        ctx.strokeRect(p.x - 5 * u, p.y - 5 * u, 10 * u, 10 * u)
      }
      ctx.beginPath(); ctx.arc(k.x, k.y, 6 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    }
    const paint = () => {
      draw()
      const { previewScale, width } = useStore.getState()
      drawSketchTrail(ctx, previewScale, width / (el.getBoundingClientRect().width || width))
    }
    redraw.current = paint
    const fit = new ResizeObserver(paint)
    fit.observe(box.current!)
    const unsubscribe = useStore.subscribe(paint) // redraws without React re-renders
    const unview = useView.subscribe(paint)
    // capture phase, so these keys don't also delete layers or press the focused button while drawing
    const onKey = (e: KeyboardEvent) => {
      const { drawing, finishPath, togglePathTool } = useStore.getState()
      if (document.querySelector('dialog[open]')) return
      if (!drawing) {
        const typing = (e.target as HTMLElement).closest('input, textarea, select')
        if (e.key.toLowerCase() === 'p' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !useStore.getState().selectedId) togglePathTool()
        return
      }
      const back = e.key === 'Backspace' || e.key === 'Delete' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')
      if (e.key !== 'Enter' && e.key !== 'Escape' && !back) return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Enter') finishPath()
      else if (e.key === 'Escape') togglePathTool()
      else useStore.setState({ drawing: drawing.slice(0, -1) })
    }
    addEventListener('keydown', onKey, true)
    return () => { fit.disconnect(); unsubscribe(); unview(); removeEventListener('keydown', onKey, true) }
  }, [])

  const point = (e: PointerEvent): Point => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) * unit(), y: (e.clientY - r.top) * unit() }
  }

  /** What would a press at p start on the selected layer? */
  const handleAt = (p: Point): Drag | null => {
    const { layers, selectedId, currentTime } = useStore.getState()
    const found = layers.find((v) => v.id === selectedId)
    const l = found && worldState(found, layers, currentTime)
    if (!l || l.locked || l.type === 'adjustment' || l.type === 'camera' || is3D(l) || !isActive(l, currentTime) || routeFor(l, layers, currentTime)) return null
    p = inScene(l, p)
    const u = unit() / (lensOf(l)?.zoom ?? 1), near = (q: Point, r: number) => Math.hypot(p.x - q.x, p.y - q.y) <= r * u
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
    const sketch = useSketch.getState()
    if (sketch.recording) return
    if (sketch.armed) {
      if (e.button === 0) startSketch(canvas.current!, e)
      return
    }
    useStore.getState().setPlaying(false)
    const p = point(e)
    const { drawing, layers: all, currentTime: now, width: w, height: h_ } = useStore.getState()
    if (drawing) {
      const camera = activeCamera(all, now), last = drawing.at(-1)
      const shown = last && project(camera, last, w, h_)
      const first = drawing.length > 2 && project(camera, drawing[0], w, h_)
      if (first && Math.hypot(p.x - first.x, p.y - first.y) <= 9 * unit()) return useStore.getState().finishPath(true)
      // the second press of a double-click lands on the first, so it adds nothing
      if (!shown || Math.hypot(p.x - shown.x, p.y - shown.y) > 6 * unit())
      {
        useStore.setState({ drawing: [...drawing, unproject(camera, p, w, h_)] })
        pulling.current = { index: drawing.length, start: p }
        canvas.current!.setPointerCapture(e.pointerId)
      }
      return
    }
    const { selectedId: id, layers: list } = useStore.getState()
    const picked = list.find((l) => l.id === id)
    if (picked && !picked.parentId && !picked.threeD && !picked.locked) {
      const camera = activeCamera(list, now)
      const seg = segments(picked).find((s) => { const at = project(camera, s.handle, w, h_); return Math.hypot(p.x - at.x, p.y - at.y) <= 9 * unit() })
      if (seg) {
        bending.current = { layer: picked.id, key: seg.a.id, mid: seg.mid }
        canvas.current!.setPointerCapture(e.pointerId)
        return
      }
    }
    let next = handleAt(p)
    if (!next) {
      const { layers, select, currentTime, width, height, perspective } = useStore.getState()
      const hit = layers.map((l) => worldState(l, layers, currentTime)).reverse().find((l) => isActive(l, currentTime) && !l.locked && l.type !== 'adjustment' && l.type !== 'camera'
        && (is3D(l) ? inQuad(inScene(l, p), corners3D(l, width, height, perspective)) : onRoute(l, inScene(l, p)) ?? contains(l, inScene(l, p))))
      const before = useStore.getState()
      if (e.shiftKey && hit && before.selectedId && before.selectedId !== hit.id) // Shift adds to the selection
        useStore.setState({ selectedId: hit.id, picked: new Set([...before.picked, before.selectedId, hit.id]) })
      else if (!e.shiftKey || before.selectedId !== hit?.id) select(hit?.id ?? null)
      const pinned = hit && routeFor(hit, layers, currentTime)?.centred === false
      if (hit && !pinned) next = { mode: 'move', layer: hit, start: inScene(hit, p) }
    }
    drag.current = next
    canvas.current!.setPointerCapture(e.pointerId)
  }

  const moveTo = (e: PointerEvent) => {
    const sketch = useSketch.getState()
    if (sketch.armed || sketch.recording) {
      canvas.current!.style.cursor = 'crosshair'
      return
    }
    let p = point(e)
    const d = drag.current
    const pull = pulling.current, path = useStore.getState().drawing
    if (pull && path && Math.hypot(p.x - pull.start.x, p.y - pull.start.y) > 4 * unit()) {
      const { layers, currentTime, width, height } = useStore.getState()
      const q = unproject(activeCamera(layers, currentTime), p, width, height)
      hover.current = null
      return useStore.setState({ drawing: path.map((a, i) => (i === pull.index ? { ...a, hx: q.x - a.x, hy: q.y - a.y } : a)) })
    }
    if (pull) return
    const bend = bending.current
    if (bend) {
      const { layers, currentTime, width, height } = useStore.getState()
      const q = unproject(activeCamera(layers, currentTime), p, width, height)
      return setBend(bend.layer, bend.key, [q.x - bend.mid.x, q.y - bend.mid.y])
    }
    if (useStore.getState().drawing) {
      hover.current = p
      canvas.current!.style.cursor = 'crosshair'
      return redraw.current()
    }
    if (!d) {
      const mode = handleAt(p)?.mode
      canvas.current!.style.cursor = mode === 'resize' ? 'nwse-resize' : mode === 'rotate' ? 'grab' : 'default'
      return
    }
    const l = d.layer
    p = inScene(l, p)
    let patch: Partial<Layer>
    if (d.mode === 'move') {
      const { width, height, perspective } = useStore.getState()
      let dx = p.x - d.start.x, dy = p.y - d.start.y
      // Shift keeps the drag on one axis; `lock` is the axis that must not move
      const lock = e.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? 'y' : 'x') : undefined
      if (lock === 'x') dx = 0
      if (lock === 'y') dy = 0
      guides.current = []
      if (is3D(l)) { // the pointer moves in screen space, so undo the depth scaling; no snapping
        const f = depthScale(perspective, l.z) || 1
        dx /= f
        dy /= f
      } else if (!lensOf(l) && useView.getState().snap && !e.altKey) { // no snapping under a camera
        const b = boxOf(l)
        const moved = { left: b.left + dx, right: b.right + dx, top: b.top + dy, bottom: b.bottom + dy }
        const snapped = snap(moved, siblingBoxes(l.id), width, height, 6 * unit(), lock)
        guides.current = snapped.guides // set before update(), which redraws
        dx += snapped.dx
        dy += snapped.dy
      }
      patch = { x: l.x + dx, y: l.y + dy }
    }
    else if (d.mode === 'resize') patch = resize(l, d.sx, d.sy, p)
    else {
      const r = l.rotation + angle(l, p) - d.startAngle
      patch = { rotation: e.shiftKey ? Math.round(r / 15) * 15 : r }
    }
    // the drag works on screen positions; convert back into the parent's space
    const { layers, currentTime, update } = useStore.getState()
    const frame = parentFrame(l, layers, currentTime)
    if (patch.x !== undefined && patch.y !== undefined) Object.assign(patch, toLocalPoint({ x: patch.x, y: patch.y }, frame))
    if (patch.x !== undefined && patch.y !== undefined) {
      const w = wiggleOffset(l, currentTime) // store the resting position, not the shaken one
      patch.x -= w.x
      patch.y -= w.y
    }
    // the direction of travel is added on top of the stored rotation
    if (patch.rotation !== undefined) patch.rotation -= frame.rotation + (l.autoOrient ? heading(l, currentTime) : 0)
    // expressions are added on top of what is stored, so take their share back off
    const raw = layers.find((o) => o.id === l.id)!
    for (const prop of ['x', 'y', 'rotation'] as const)
      if (patch[prop] !== undefined && raw.expressions?.[prop]?.enabled)
        patch[prop]! -= getAnimatedPropertyValue(raw, prop, currentTime, layers.indexOf(raw)) - keyedValue(raw, prop, currentTime)
    update(l.id, patch)
  }

  const end = () => {
    drag.current = null
    guides.current = []
    redraw.current()
  }

  return (
    <main className="flex min-h-0 min-w-0 flex-col bg-[#121212] p-2">
      <ViewBar />
      <MotionSketch />
      <div ref={box} className="relative min-h-0 w-full flex-1 overflow-hidden">
        <canvas ref={canvas}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 touch-none ring-1 ring-[#2a2a2a]"
          onPointerDown={down} onPointerMove={moveTo} onPointerUp={(e) => { bending.current = pulling.current = null; end() }} onPointerCancel={(e) => { bending.current = pulling.current = null; end() }} onDoubleClick={() => useStore.getState().finishPath()}
          onPointerLeave={() => { hover.current = null; redraw.current() }} />
        {drawing && (
          <p role="status" className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded bg-black/80 px-3 py-1">
            Click to add points. Double-click or Enter to finish, Esc to cancel.
          </p>
        )}
      </div>
    </main>
  )
}
