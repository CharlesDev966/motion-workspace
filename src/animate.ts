import type { Layer } from './store'

export const PROPS = ['x', 'y', 'scale', 'rotation', 'opacity', 'blur', 'shadowBlur'] as const
export type Prop = (typeof PROPS)[number]
export const EASINGS = ['linear', 'easeIn', 'easeOut', 'easeInOut'] as const
export type Easing = (typeof EASINGS)[number]
export interface Keyframe { id: string; time: number; value: number; easing: Easing }
export type Keyframes = Partial<Record<Prop, Keyframe[]>>

// cubic-bezier control points [x1, y1, x2, y2], as in CSS
const curves: Record<Easing, [number, number, number, number]> = {
  linear: [0, 0, 1, 1], easeIn: [0.42, 0, 1, 1], easeOut: [0, 0, 0.58, 1], easeInOut: [0.42, 0, 0.58, 1],
}
const bezier = (u: number, a: number, b: number) =>
  3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3

/** Eased progress for linear progress p (0..1): solve x(u) = p by bisection, return y(u). */
export function ease(easing: Easing, p: number) {
  if (easing === 'linear' || p <= 0 || p >= 1) return p
  const [x1, y1, x2, y2] = curves[easing]
  let lo = 0, hi = 1
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (bezier(mid, x1, x2) < p) lo = mid
    else hi = mid
  }
  return bezier((lo + hi) / 2, y1, y2)
}

/** keys are sorted by time. A segment uses the easing of its left keyframe. */
function valueAt(keys: Keyframe[], t: number) {
  const next = keys.findIndex((k) => k.time > t)
  if (next === 0) return keys[0].value
  if (next < 0) return keys[keys.length - 1].value
  const a = keys[next - 1], b = keys[next]
  return a.value + (b.value - a.value) * ease(a.easing, (t - a.time) / (b.time - a.time))
}

export function getAnimatedLayerState(layer: Layer, currentTime: number): Layer {
  const state = { ...layer }
  for (const prop of PROPS) {
    const keys = layer.keyframes[prop]
    if (keys?.length) state[prop] = valueAt(keys, currentTime)
  }
  return state
}
