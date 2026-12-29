import { getAnimatedLayerState, heading, type Keyframe, type Prop } from './animate'
import { wiggleOffset } from './wiggle'
import { rotate } from './geometry'
import type { Layer } from './store'

type Frame = Pick<Layer, 'x' | 'y' | 'scale' | 'rotation'>
const ROOT: Frame = { x: 0, y: 0, scale: 1, rotation: 0 }

/** Layer state at time t with every parent's position, scale and rotation applied. */
export function worldState(layer: Layer, layers: Layer[], t: number, shake = true): Layer {
  const own = getAnimatedLayerState(layer, t, layers.indexOf(layer))
  if (shake) {
    const w = wiggleOffset(layer, t)
    own.x += w.x
    own.y += w.y
  }
  if (layer.autoOrient) own.rotation += heading(layer, t)
  const parent = layers.find((l) => l.id === layer.parentId)
  if (!parent) return own
  const p = worldState(parent, layers, t, shake)
  const r = rotate({ x: own.x * p.scale, y: own.y * p.scale }, p.rotation)
  return { ...own, x: p.x + r.x, y: p.y + r.y, scale: own.scale * p.scale, rotation: own.rotation + p.rotation }
}

export const parentFrame = (layer: Layer, layers: Layer[], t: number, shake = true): Frame => {
  const parent = layers.find((l) => l.id === layer.parentId)
  return parent ? worldState(parent, layers, t, shake) : ROOT
}

export function toLocalPoint(p: { x: number; y: number }, frame: Frame) {
  const r = rotate({ x: p.x - frame.x, y: p.y - frame.y }, -frame.rotation)
  return { x: r.x / (frame.scale || 1), y: r.y / (frame.scale || 1) }
}

/** True if `id` is `ancestorId` or sits below it. */
export function isDescendant(layers: Layer[], id: string, ancestorId: string) {
  const seen = new Set<string>()
  for (let l = layers.find((v) => v.id === id); l && !seen.has(l.id); l = layers.find((v) => v.id === l!.parentId)) {
    if (l.id === ancestorId) return true
    seen.add(l.id)
  }
  return false
}

/** Change a layer's parent without it jumping on screen at time t (keyframes are converted too). */
export function reparent(layer: Layer, parentId: string, layers: Layer[], t: number): Layer {
  const from = parentFrame(layer, layers, t, false) // shake must not be baked in
  const to = parentFrame({ ...layer, parentId }, layers, t, false)
  const point = (x: number, y: number) => {
    const r = rotate({ x: x * from.scale, y: y * from.scale }, from.rotation)
    return toLocalPoint({ x: from.x + r.x, y: from.y + r.y }, to)
  }
  const factor = from.scale / (to.scale || 1)
  // an auto-oriented mover turns with its converted positions, so its rotation must not turn as well
  const travels = layer.autoOrient && !!(layer.keyframes.x?.length || layer.keyframes.y?.length)
  const turn = travels ? 0 : from.rotation - to.rotation
  const keyframes = { ...layer.keyframes }
  const convert = (prop: Prop, fn: (k: Keyframe) => number) => {
    if (keyframes[prop]) keyframes[prop] = keyframes[prop]!.map((k) => ({ ...k, value: fn(k) }))
  }
  convert('scale', (k) => k.value * factor)
  convert('rotation', (k) => k.value + turn)
  const { x: xs = [], y: ys = [] } = layer.keyframes
  if (xs.length || ys.length) {
    // rotation mixes x and y, so both need a key at every time either one had
    const times = [...new Set([...xs, ...ys].map((k) => k.time))].sort((a, b) => a - b)
    for (const axis of ['x', 'y'] as const)
      keyframes[axis] = times.map((time) => {
        const at = getAnimatedLayerState({ ...layer, expressions: undefined }, time)
        const existing = layer.keyframes[axis]?.find((k) => k.time === time)
        const easing = existing?.easing ?? [...xs, ...ys].find((k) => k.time === time)!.easing
        const bezier = (existing ?? [...xs, ...ys].find((k) => k.time === time))!.bezier
        return { id: existing?.id ?? crypto.randomUUID(), time, easing, bezier, value: point(at.x, at.y)[axis] }
      })
  }
  return { ...layer, parentId, keyframes, ...point(layer.x, layer.y), scale: layer.scale * factor, rotation: layer.rotation + turn }
}
