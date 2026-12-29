import { create } from 'zustand'
import { activeCamera, lensFor, unproject } from '../camera'
import type { Keyframe } from '../animate'
import type { Point } from '../geometry'
import { useStore, type Layer } from '../store'
import { is3D } from '../three'
import { parentFrame, toLocalPoint } from '../transform'
import { wiggleOffset } from '../wiggle'

export interface Sample { time: number; x: number; y: number }

export const useSketch = create(() => ({
  open: false, armed: false, recording: false,
  speed: 1, smoothing: 4, orient: false,
}))

/** Position can be sketched on flat, unlocked, visible layers. */
export const canSketch = (l?: Layer) => !!l && !l.locked && l.type !== 'camera' && l.type !== 'adjustment' && !is3D(l)

/** Point of the fitted segment a..b at time t, curved by `bend`. */
function onSegment(a: Sample, b: Sample, bend: [number, number], t: number) {
  const p = (t - a.time) / (b.time - a.time), arc = 4 * p * (1 - p)
  return { x: a.x + (b.x - a.x) * p + bend[0] * arc, y: a.y + (b.y - a.y) * p + bend[1] * arc }
}

/** The pull that makes the segment pass through where the hand was halfway through its time. */
function fitBend(s: Sample[], i: number, j: number): [number, number] {
  const a = s[i], b = s[j], mid = (a.time + b.time) / 2
  let k = i + 1
  while (k < j && s[k].time < mid) k++
  const u = s[k - 1], v = s[k], f = (mid - u.time) / (v.time - u.time)
  const x = u.x + (v.x - u.x) * f - (a.x + b.x) / 2, y = u.y + (v.y - u.y) * f - (a.y + b.y) / 2
  return j - i > 1 && Math.hypot(x, y) > 0.5 ? [x, y] : [0, 0]
}

/** Indexes of sharp turns, which must survive any smoothing. */
function corners(s: Sample[], reach: number) {
  const found: { i: number; turn: number }[] = []
  for (let i = 1; i < s.length - 1; i++) {
    let a = i - 1, b = i + 1
    while (a > 0 && Math.hypot(s[a].x - s[i].x, s[a].y - s[i].y) < reach) a--
    while (b < s.length - 1 && Math.hypot(s[b].x - s[i].x, s[b].y - s[i].y) < reach) b++
    const inX = s[i].x - s[a].x, inY = s[i].y - s[a].y, outX = s[b].x - s[i].x, outY = s[b].y - s[i].y
    if (Math.hypot(inX, inY) < reach || Math.hypot(outX, outY) < reach) continue
    const turn = Math.abs(Math.atan2(inX * outY - inY * outX, inX * outX + inY * outY))
    if (turn < 1.2) continue // about 70 degrees
    const last = found.at(-1)
    if (last && i - last.i < 5) { if (turn > last.turn) found[found.length - 1] = { i, turn } }
    else found.push({ i, turn })
  }
  return found.map((c) => c.i)
}

/**
 * Ramer-Douglas-Peucker, measured at equal times so pauses and speed changes survive.
 * Returns the kept samples, each with the bend of the segment that follows it.
 */
export function simplify(s: Sample[], smoothing: number) {
  const tolerance = 0.5 + smoothing * smoothing * 0.35
  const bends = new Map<number, [number, number]>()
  const split = (i: number, j: number) => {
    const bend = fitBend(s, i, j)
    let worst = 0, at = -1
    for (let k = i + 1; k < j; k++) {
      const q = onSegment(s[i], s[j], bend, s[k].time), d = Math.hypot(s[k].x - q.x, s[k].y - q.y)
      if (d > worst) { worst = d; at = k }
    }
    if (worst > tolerance) { split(i, at); split(at, j) }
    else bends.set(i, bend)
  }
  const anchors = [0, ...corners(s, Math.max(12, tolerance * 2)), s.length - 1]
  for (let n = 1; n < anchors.length; n++) split(anchors[n - 1], anchors[n])
  return [...bends.keys(), s.length - 1].sort((a, b) => a - b).map((i) => ({ ...s[i], bend: bends.get(i) }))
}

/** Turn unevenly timed pointer events into one sample per frame, then take the shake out. */
export function toFrames(raw: Sample[], fps: number, smoothing: number): Sample[] {
  const out: Sample[] = []
  let k = 0
  for (let f = Math.round(raw[0].time * fps); f <= Math.round(raw.at(-1)!.time * fps); f++) {
    const time = f / fps
    while (k < raw.length - 2 && raw[k + 1].time < time) k++
    const a = raw[k], b = raw[k + 1] ?? a
    const p = b.time > a.time ? Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time))) : 1
    out.push({ time, x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p })
  }
  const keep = new Set([0, out.length - 1, ...corners(out, 12)])
  let points = out
  for (let pass = 0; pass < smoothing; pass++)
    points = points.map((q, i) => keep.has(i) ? q : {
      time: q.time, x: (points[i - 1].x + 2 * q.x + points[i + 1].x) / 4, y: (points[i - 1].y + 2 * q.y + points[i + 1].y) / 4,
    })
  return points
}

/** Write the recording into the layer as one store change, so it is one undo step. */
function bake(layerId: string, raw: Sample[]) {
  const { layers, fps, duration } = useStore.getState()
  const layer = layers.find((l) => l.id === layerId)
  if (!layer || !raw.length) return
  const { smoothing } = useSketch.getState()
  const samples = toFrames(raw, fps, smoothing)
  if (samples.length < 2) return // a click, not a gesture
  const points = simplify(samples, smoothing)
  const start = samples[0].time, end = samples.at(-1)!.time, half = 0.5 / fps
  const keyframes = { ...layer.keyframes }
  for (const axis of ['x', 'y'] as const) {
    const old = keyframes[axis] ?? []
    const before = old.filter((k) => k.time < start - half)
    if (before.length) before[before.length - 1] = { ...before.at(-1)!, bend: undefined } // its curve would distort the join
    keyframes[axis] = [
      ...before,
      ...points.map((p): Keyframe => ({
        id: crypto.randomUUID(), time: p.time, value: p[axis], easing: 'linear',
        ...(axis === 'x' && p.bend && (p.bend[0] || p.bend[1]) ? { bend: p.bend } : {}),
      })),
      ...old.filter((k) => k.time > end + half),
    ]
  }
  const next: Layer = {
    ...layer, keyframes,
    // an expression on position would distort the recorded gesture, so switch it off
    ...(layer.expressions && { expressions: {
      ...layer.expressions,
      ...(layer.expressions.x && { x: { ...layer.expressions.x, enabled: false } }),
      ...(layer.expressions.y && { y: { ...layer.expressions.y, enabled: false } }),
    } }),
    autoOrient: layer.autoOrient || useSketch.getState().orient,
    inPoint: Math.min(layer.inPoint, start),
    outPoint: Math.max(layer.outPoint, Math.min(duration, end + 1 / fps)),
  }
  useStore.setState({ layers: layers.map((l) => (l.id === layerId ? next : l)), selectedKey: null })
}

let session: { layerId: string; trail: Point[]; stop: (keep: boolean) => void } | null = null

export const cancelSketch = () => {
  session?.stop(false)
  useSketch.setState({ armed: false })
}

/** Begin recording from a pointerdown on the preview canvas. */
export function startSketch(canvas: HTMLCanvasElement, event: { clientX: number; clientY: number; pointerId: number }) {
  const { selectedId, layers, currentTime, fps, duration } = useStore.getState()
  const layer = layers.find((l) => l.id === selectedId)
  if (session || !canSketch(layer)) return
  const id = layer!.id, speed = useSketch.getState().speed
  const first = Math.round(currentTime * fps), last = Math.round(duration * fps) - 1
  if (first >= last) return alert('Move the playhead earlier: there is no time left to record.')

  const samples: Sample[] = [] // one per pointer event
  const trail: Point[] = []
  let pointer = event, raf = 0, lastEvent = 0
  const began = performance.now()

  /** Composition time for a moment on the clock. */
  const timeAt = (now: number) => Math.min(last / fps, (first + (Math.max(0, now - began) / 1000) * speed * fps) / fps)

  const record = (now: number) => {
    const state = useStore.getState()
    const l = state.layers.find((v) => v.id === id)!
    const time = timeAt(now), box = canvas.getBoundingClientRect()
    const screen = {
      x: ((pointer.clientX - box.left) * state.width) / box.width,
      y: ((pointer.clientY - box.top) * state.height) / box.height,
    }
    // screen -> camera scene -> parent space, using where camera and parent are at this moment
    const camera = activeCamera(state.layers, time)
    const scene = unproject(camera && lensFor(camera, l, state.perspective), screen, state.width, state.height)
    const local = toLocalPoint(scene, parentFrame(l, state.layers, time))
    const shake = wiggleOffset(l, time)
    samples.push({ time, x: local.x - shake.x, y: local.y - shake.y })
    trail.push(screen)
  }

  const move = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return
    pointer = e
    lastEvent = performance.now()
    record(lastEvent)
  }
  const up = (e: PointerEvent) => { if (e.pointerId === event.pointerId) { pointer = e; record(performance.now()); session?.stop(true) } }
  const cancel = () => session?.stop(false)

  session = {
    layerId: id, trail,
    stop: (keep) => {
      cancelAnimationFrame(raf)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
      session = null
      useSketch.setState({ recording: false, armed: !keep })
      if (keep) bake(id, samples)
      useStore.setState({ currentTime: first / fps }) // rewind, ready to replay
    },
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', cancel)
  useStore.getState().setPlaying(false)
  useSketch.setState({ recording: true })
  record(began)

  const tick = (now: number) => {
    const time = timeAt(now)
    // a resting pointer sends no events, so note that it is still there (only after a real pause)
    if (now - lastEvent > 60 || time >= last / fps) record(now)
    useStore.setState({ currentTime: Math.floor(time * fps + 1e-6) / fps })
    if (time >= last / fps) session?.stop(true)
    else raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

/** Live path, drawn over the preview in composition pixels. */
export function drawSketchTrail(ctx: CanvasRenderingContext2D, scale: number, px: number) {
  if (!session?.trail.length) return
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.strokeStyle = ctx.fillStyle = '#f43f5e'
  ctx.lineWidth = 2 * px
  ctx.beginPath()
  for (const p of session.trail) ctx.lineTo(p.x, p.y)
  ctx.stroke()
  for (const p of session.trail) ctx.fillRect(p.x - 1.5 * px, p.y - 1.5 * px, 3 * px, 3 * px)
  ctx.restore()
}
