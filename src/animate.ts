import type { Layer } from './store'
import { getAnimatedPropertyValue } from './utils/expressionEngine'

export const PROPS = ['x', 'y', 'scale', 'rotation', 'opacity', 'blur', 'shadowBlur', 'gradientAngle',
  'trimStart', 'trimEnd', 'trimOffset', 'brightness', 'contrast', 'saturation', 'hue',
  'rotateX', 'rotateY', 'z', 'panX', 'panY', 'zoom', 'tilt', 'parallax', 'maskScale',
  'repCopies', 'repX', 'repY', 'repScale', 'repRotate', 'repRadius', 'repStart', 'repFalloff', 'speed', 'pathOffset', 'pathRadius', 'counterValue'] as const
export type Prop = (typeof PROPS)[number]
export const EASINGS = ['linear', 'easeIn', 'easeOut', 'easeInOut'] as const
export type Easing = (typeof EASINGS)[number]
export type Bezier = [x1: number, y1: number, x2: number, y2: number]
/** bezier, when set, overrides the named easing. */
export interface Keyframe { id: string; time: number; value: number; easing: Easing; bezier?: Bezier; bend?: [number, number] }
export type Keyframes = Partial<Record<Prop, Keyframe[]>>

// cubic-bezier control points [x1, y1, x2, y2], as in CSS
export const curves: Record<Easing, Bezier> = {
  linear: [0, 0, 1, 1], easeIn: [0.42, 0, 1, 1], easeOut: [0, 0, 0.58, 1], easeInOut: [0.42, 0, 0.58, 1],
}
const bezier = (u: number, a: number, b: number) =>
  3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3

/** Pure solver: eased progress for linear progress p (0..1). Finds x(u) = p by bisection, returns y(u). */
export function cubicBezier([x1, y1, x2, y2]: Bezier, p: number) {
  if (p <= 0 || p >= 1) return p
  let lo = 0, hi = 1
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (bezier(mid, x1, x2) < p) lo = mid
    else hi = mid
  }
  return bezier((lo + hi) / 2, y1, y2)
}

/** keys are sorted by time. A segment uses the easing of its left keyframe. */
export function valueAt(keys: Keyframe[], t: number) {
  const next = keys.findIndex((k) => k.time > t)
  if (next === 0) return keys[0].value
  if (next < 0) return keys[keys.length - 1].value
  const a = keys[next - 1], b = keys[next]
  return a.value + (b.value - a.value) * cubicBezier(a.bezier ?? curves[a.easing], (t - a.time) / (b.time - a.time))
}

const HEADING_STEP = 0.01 // seconds either side of the playhead

/** Direction of travel in degrees, from the position keyframes. While a layer rests it keeps the last direction it moved in. */
export function heading(layer: Layer, time: number): number {
  const keys = [...(layer.keyframes.x ?? []), ...(layer.keyframes.y ?? [])]
  const driven = layer.expressions?.x?.enabled || layer.expressions?.y?.enabled
  if (!keys.length && !driven) return 0
  const times = keys.map((k) => k.time).sort((a, b) => a - b)
  const first = times[0], last = times[times.length - 1]
  const at = (t: number) => {
    const a = getAnimatedLayerState(layer, t - HEADING_STEP), b = getAnimatedLayerState(layer, t + HEADING_STEP)
    const dx = b.x - a.x, dy = b.y - a.y
    return Math.hypot(dx, dy) > 1e-4 ? (Math.atan2(dy, dx) * 180) / Math.PI : null
  }
  const now = at(time)
  if (now !== null) return now
  // resting: look back to where it last moved, or ahead to where it will first move
  for (const t of [...times].reverse()) if (t <= Math.min(time, last)) { const a = at(t - HEADING_STEP); if (a !== null) return a }
  for (const t of times) if (t >= first) { const a = at(t + HEADING_STEP); if (a !== null) return a }
  return 0
}

/** A property from its keyframes alone (including the curve of a motion path). */
export function keyedValue(layer: Layer, prop: Prop, time: number): number {
  const keys = layer.keyframes[prop]
  if (!keys?.length) return layer[prop]
  const value = valueAt(keys, time)
  if (prop !== 'x' && prop !== 'y') return value
  // spatial curve: x keyframes carry how far the middle of each segment is pulled off the straight line
  const xs = layer.keyframes.x, ys = layer.keyframes.y
  if (!xs || !ys) return value
  const i = xs.findIndex((k) => k.time >= time)
  const a = xs[i - 1], b = xs[i]
  if (!a?.bend || time <= a.time || time >= b.time) return value
  const ya = ys.find((k) => Math.abs(k.time - a.time) < 0.001)
  if (!ya || !ys.some((k) => Math.abs(k.time - b.time) < 0.001)) return value
  const own = prop === 'x' ? a : ya
  const p = cubicBezier(own.bezier ?? curves[own.easing], (time - a.time) / (b.time - a.time))
  return value + 4 * p * (1 - p) * a.bend[prop === 'x' ? 0 : 1]
}

/** `index` is the layer's place in the stack, for staggering formulas. */
export function getAnimatedLayerState(layer: Layer, currentTime: number, index = 0): Layer {
  const state = { ...layer }
  for (const prop of PROPS)
    if (layer.keyframes[prop]?.length || layer.expressions?.[prop]?.enabled)
      state[prop] = getAnimatedPropertyValue(layer, prop, currentTime, index)
  // overshoot curves may pass the end values; keep results drawable
  state.opacity = Math.min(1, Math.max(0, state.opacity))
  state.scale = Math.max(0, state.scale)
  state.blur = Math.max(0, state.blur)
  state.shadowBlur = Math.max(0, state.shadowBlur)
  for (const p of ['rotateX', 'rotateY'] as const) state[p] = Math.min(90, Math.max(-90, state[p]))
  state.z = Math.min(500, Math.max(-500, state.z))
  state.parallax = Math.min(200, Math.max(0, state.parallax))
  state.trimStart = Math.min(100, Math.max(0, state.trimStart))
  state.trimEnd = Math.min(100, Math.max(0, state.trimEnd))
  for (const p of ['contrast', 'saturation'] as const) state[p] = Math.min(200, Math.max(0, state[p]))
  state.brightness = Math.min(300, Math.max(0, state.brightness)) // room for flashes
  state.maskScale = Math.min(100, Math.max(0, state.maskScale))
  state.zoom = Math.min(800, Math.max(10, state.zoom))
  state.speed = Math.min(400, Math.max(0, state.speed)) // 0 is a freeze frame
  state.pathOffset = Math.min(200, Math.max(-100, state.pathOffset))
  state.pathRadius = Math.max(1, state.pathRadius)
  return state
}
