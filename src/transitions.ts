import { getAnimatedLayerState, type Bezier, type Keyframe, type Prop } from './animate'
import { useStore, type Layer } from './store'

const easeIn: Bezier = [0.55, 0, 1, 0.45], easeOut: Bezier = [0, 0.55, 0.45, 1], smooth: Bezier = [0.45, 0, 0.55, 1], pop: Bezier = [0.34, 1.56, 0.64, 1]

export const CATEGORIES = [
  ['Match Cuts', ['Zoom Punch In/Out', 'Whip Pan Left', 'Whip Pan Right', 'Spin Morph 180°', 'Scale Snap']],
  ['Dissolves & Glows', ['Cross Dissolve', 'Blur Dissolve', 'Flash White']],
  ['3D & Wipes', ['3D Card Flip Y', 'Iris Circle Wipe']],
] as const
export type Transition = (typeof CATEGORIES)[number][1][number]

export const canTransition = (l: Layer) => l.type !== 'camera' && l.type !== 'adjustment' && !l.backdrop && !l.locked && l.visible

/** Where two layers meet or overlap if they are already close, otherwise the playhead. */
export function cutBetween(from: Layer, to: Layer, playhead: number, fps: number) {
  const meet = Math.abs(from.outPoint - to.inPoint) <= 1.5 && from.inPoint < to.inPoint
  return Math.round((meet ? (from.outPoint + to.inPoint) / 2 : playhead) * fps) / fps
}

// [seconds from the cut, value, curve towards the next key]
type Track = [number, number, Bezier?][]
type Plan = { from: Partial<Record<Prop, Track>>; to: Partial<Record<Prop, Track>>; overlap?: boolean; setup?: Partial<Layer> }

/** The keys of one preset. h is half the length, f one frame; `a` and `b` are the two layers at the cut. */
function plan(name: Transition, a: Layer, b: Layer, h: number, f: number, width: number): Plan {
  // a hard cut hides the outgoing layer at the cut, so its last key sits one frame before
  const out = (v0: number, v1: number, curve = easeIn): Track => [[-h, v0, curve], [-f, v1]]
  const inn = (v0: number, v1: number, curve = easeOut): Track => [[0, v0, curve], [h, v1]]
  const across = (v0: number, v1: number): Track => [[-h, v0, smooth], [h - f, v1]]
  const blurred = { motionBlur: true }
  switch (name) {
    case 'Zoom Punch In/Out':
      return { from: { scale: out(a.scale, a.scale * 2.5) }, to: { scale: inn(b.scale * 2.5, b.scale) }, setup: blurred }
    case 'Whip Pan Left':
    case 'Whip Pan Right': {
      const d = name === 'Whip Pan Left' ? -width : width
      return { from: { x: out(a.x, a.x + d) }, to: { x: inn(b.x - d, b.x) }, setup: blurred }
    }
    case 'Spin Morph 180°':
      return {
        from: { rotation: out(a.rotation, a.rotation + 90), scale: out(a.scale, a.scale * 0.6) },
        to: { rotation: inn(b.rotation - 90, b.rotation), scale: inn(b.scale * 0.6, b.scale) }, setup: blurred,
      }
    case 'Scale Snap':
      return { from: { scale: out(a.scale, 0) }, to: { scale: inn(0, b.scale, pop) } }
    case 'Cross Dissolve':
      return { from: { opacity: across(a.opacity, 0) }, to: { opacity: across(0, b.opacity) }, overlap: true }
    case 'Blur Dissolve':
      return {
        from: { blur: across(0, 25), opacity: across(a.opacity, 0) },
        to: { blur: across(25, 0), opacity: across(0, b.opacity) }, overlap: true,
      }
    case 'Flash White': // both layers are solid and brightest on the cut itself
      return {
        from: { brightness: [[-h, a.brightness, easeIn], [0, 250]], opacity: [[0, a.opacity, smooth], [h - f, 0]] },
        to: { brightness: [[0, 250, easeOut], [h, b.brightness]], opacity: [[-h, 0, smooth], [0, b.opacity]] }, overlap: true,
      }
    case '3D Card Flip Y':
      return { from: { rotateY: out(0, 90) }, to: { rotateY: inn(-90, 0) }, setup: { threeD: true } }
    case 'Iris Circle Wipe':
      return { from: { maskScale: out(100, 0, smooth) }, to: { maskScale: inn(0, 100, smooth) }, setup: { mask: 'iris' } }
  }
}

const MARK = 'tx-' // ids of generated keys, so trying another preset on the same cut replaces them

function write(layer: Layer, tracks: Partial<Record<Prop, Track>>, cut: number, fps: number) {
  const keyframes = { ...layer.keyframes }
  const frame = (t: number) => Math.round(t * fps)
  for (const [prop, track] of Object.entries(tracks) as [Prop, Track][]) {
    const made: Keyframe[] = track.map(([offset, value, bezier]) =>
      ({ id: MARK + crypto.randomUUID(), time: frame(cut + offset) / fps, value, easing: 'linear', bezier }))
    const first = frame(made[0].time), last = frame(made[made.length - 1].time)
    const kept = (keyframes[prop] ?? []).filter((k) => frame(k.time) < first || frame(k.time) > last)
    keyframes[prop] = [...kept, ...made].sort((a, b) => a.time - b.time)
  }
  return keyframes
}

/** Drop the keys an earlier preset left around this cut. */
function clear(layer: Layer, cut: number, reach: number): Layer {
  const keyframes = { ...layer.keyframes }
  for (const prop of Object.keys(keyframes) as Prop[]) {
    keyframes[prop] = keyframes[prop]!.filter((k) => !k.id.startsWith(MARK) || Math.abs(k.time - cut) > reach)
    if (!keyframes[prop]!.length) delete keyframes[prop]
  }
  return { ...layer, keyframes }
}

/** Write a preset as ordinary keyframes and trim the two layers to the cut. One undo step. */
export function applyTransition(name: Transition, fromId: string, toId: string, length: number) {
  const { layers, currentTime, duration, fps, width } = useStore.getState()
  const a = layers.find((l) => l.id === fromId), b = layers.find((l) => l.id === toId)
  if (!a || !b || a === b || !canTransition(a) || !canTransition(b)) return 'Pick two different, unlocked layers.'
  const cut = cutBetween(a, b, currentTime, fps), f = 1 / fps
  const h = Math.floor(Math.min(length / 2, cut, duration - cut) * fps) / fps
  if (h < 2 * f) return 'Move the playhead away from the start or end.'
  const from = clear(a, cut, 0.8), to = clear(b, cut, 0.8)
  const p = plan(name, getAnimatedLayerState(from, cut - h), getAnimatedLayerState(to, cut + h), h, f, width)
  const tail = p.overlap ? h : 0
  const next = new Map<string, Layer>([
    [a.id, { ...from, ...p.setup, keyframes: write(from, p.from, cut, fps), inPoint: Math.min(a.inPoint, cut - h), outPoint: cut + tail }],
    [b.id, { ...to, ...p.setup, keyframes: write(to, p.to, cut, fps), inPoint: cut - tail, outPoint: b.outPoint > cut + h ? b.outPoint : Math.min(duration, cut + h) }],
  ])
  useStore.setState({
    layers: layers.map((l) => next.get(l.id) ?? l),
    selectedId: a.id, selectedKey: null, isPlaying: false, currentTime: Math.max(0, cut - h),
  })
  return null
}
