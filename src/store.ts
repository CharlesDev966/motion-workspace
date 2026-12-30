import { controlKey, findLayer, mapLayer, withValue, type TemplateControl } from './template'
import type { Expressions } from './utils/expressionEngine'
import { create } from 'zustand'
import { isDescendant, reparent } from './transform'
import { pathBox } from './path'
import type { Route } from './textPath'
import type { Counter } from './counter'
import type { Blob_ } from './mesh'
import type { Effect } from './effects'
import type { Point } from './geometry'
import { EASINGS, PROPS, getAnimatedLayerState, type Bezier, type Keyframe, type Keyframes, type Prop } from './animate'

export type Blend = 'normal' | 'multiply' | 'screen' | 'overlay' | 'lighter'
import type { AnimBy, TextAnim } from './textAnim'
export type { TextAnim }
export interface Audio_ { file?: File; name: string; url: string; peaks: number[]; envelope?: number[] }
export type Mask = 'none' | 'circle' | 'rounded' | 'star' | 'iris'
export interface KeyRef { layerId: string; prop: Prop; id: string }

export type Matte = 'none' | 'alpha' | 'inverted'
export type LayerType = 'rect' | 'circle' | 'text' | 'image' | 'adjustment' | 'path' | 'camera' | 'group'
export interface Layer {
  id: string; name: string; type: LayerType
  x: number; y: number // centre of the layer
  width: number; height: number; scale: number; rotation: number; opacity: number
  fill: string; text: string; fontSize: number
  fontFamily: string; fontWeight: number; letterSpacing: number; lineHeight: number // text layers
  stops: { color: string; pos: number }[] // multi-stop linear gradient; empty uses fill, fillMid, fill2
  effects: Effect[] // the effects rack, applied in order
  repeat: boolean; repMode: 'linear' | 'radial'; repCopies: number; repX: number; repY: number
  repScale: number; repRotate: number; repRadius: number; repStart: number; repFalloff: number
  react: boolean; reactTarget: 'scale' | 'glow' | 'bounce'; reactAmount: number
  children?: Layer[] // group layers: the pre-composed layers, bottom to top
  closed: boolean // path layers
  speed: number // group layers: playback speed, percent
  ribs: number // horizontal fluted-glass bars over a mesh; 0 is off
  visible: boolean; locked: boolean
  inPoint: number; outPoint: number // seconds
  keyframes: Keyframes
  img?: HTMLImageElement
  textAnim: TextAnim
  animBy: AnimBy; animDuration: number; animOut: boolean; cursor: boolean // text animation timing
  mask: Mask
  motionBlur: boolean
  wiggle: boolean; wiggleFreq: number; wiggleAmp: number
  stroke: boolean; strokeFill: boolean; strokeColor: string; strokeWidth: number; lineCap: 'butt' | 'round'
  trimStart: number; trimEnd: number; trimOffset: number // percent, percent, degrees
  brightness: number; contrast: number; saturation: number; hue: number // percent ×3, degrees
  threeD: boolean; rotateX: number; rotateY: number; z: number
  matte: Matte // uses the layer directly above as its matte
  fillType: 'solid' | 'gradient' | 'mesh'
  baseColor: string; blobs: Blob_[]; driftSpeed: number // mesh fill; `flow` switches the drift on
  grain: number // percent, rectangles and ellipses
  maskScale: number // percent, iris mask only: 100 shows the whole layer
  fill2: string; gradientAngle: number
  fillMid: string // optional middle gradient colour; '' for two colours
  backdrop: boolean // full-bleed background, pinned to the bottom while locked
  flow: boolean // gradient or mesh moves over time
  parentId: string
  points: Point[]; smooth: boolean // path layers: fractions of width/height from the centre
  panX: number; panY: number; zoom: number; tilt: number; parallax: number // camera layers: px, px, percent, degrees, percent
  blur: number; blend: Blend
  textPath: string // text layers: '' none, 'circle', or the id of a path layer
  pathOffset: number; pathRadius: number; pathFlip: boolean // percent, px
  expressions?: Expressions
  autoOrient: boolean // turn to face the direction of travel
  along?: Route // worked out while drawing, never stored
  counter?: Counter // text layers: show a number instead of the typed text
  counterValue: number
  shadow: boolean; shadowColor: string; shadowBlur: number; shadowX: number; shadowY: number
}
export const isActive = (l: Layer, t: number) => l.visible && t >= l.inPoint && t < l.outPoint

export interface Snapshot { layers: Layer[]; templateControls: TemplateControl[] }
interface State {
  drawing: Point[] | null // clicked points while the path tool is on
  togglePathTool: () => void
  finishPath: (closed?: boolean) => void
  width: number
  height: number
  setParent: (id: string, parentId: string) => void
  past: Snapshot[]
  future: Snapshot[]
  templateControls: TemplateControl[]
  addTemplateControl: (...controls: TemplateControl[]) => void
  updateTemplateControl: (id: string, patch: Partial<Pick<TemplateControl, 'label' | 'min' | 'max' | 'step'>>) => void
  removeTemplateControl: (id: string) => void
  reorderTemplateControl: (id: string, delta: number) => void
  applyTemplateControlValue: (controlId: string, value: unknown) => void
  previewScale: 1 | 0.5
  togglePreview: () => void
  perspective: number // camera distance in px for 3D layers
  draft: boolean // preview only: skip blur and shadows
  toggleDraft: () => void
  motionBlur: boolean // master switch; a layer also needs its own
  toggleMotionBlur: () => void
  setCurves: (keys: KeyRef[], bezier: Bezier) => void
  graphOpen: boolean
  toggleGraph: () => void
  extraKeys: KeyRef[] // Shift-selected, alongside selectedKey
  duplicate: (id: string) => void
  audio: Audio_ | null
  setAudio: (audio: Audio_ | null) => void
  beatMarkers: number[] // seconds
  snapBeats: boolean
  beatOpen: boolean
  addImage: (img: HTMLImageElement, name: string) => void
  selectedKey: KeyRef | null
  toggleStopwatch: (layerId: string, props: Prop[]) => void
  selectKey: (key: KeyRef | null, additive?: boolean) => void
  moveKey: (key: KeyRef, time: number) => void
  dropKey: (key: KeyRef) => void // end of a drag: replace any key on the same frame
  removeKey: (key: KeyRef) => void
  cycleEasing: (key: KeyRef) => void
  layers: Layer[] // bottom to top
  selectedId: string | null
  currentTime: number
  duration: number
  fps: number
  isPlaying: boolean
  setTime: (t: number) => void
  setPlaying: (p: boolean) => void
  add: (type: LayerType, extra?: Partial<Layer>) => void
  update: (id: string, patch: Partial<Layer>) => void
  remove: (id: string) => void
  move: (fromId: string, toId: string) => void
  select: (id: string | null) => void
  selectedLayerIds: string[] // includes selectedId, the primary layer
  anchorId: string | null // where a Shift-click range starts
}

const frameOf = (t: number, fps: number) => Math.round(t * fps)

/** Create or update the keyframe on the frame at `time`. */
function upsert(keys: Keyframe[], time: number, value: number, fps: number): Keyframe[] {
  const frame = frameOf(time, fps)
  if (keys.some((k) => frameOf(k.time, fps) === frame))
    return keys.map((k) => (frameOf(k.time, fps) === frame ? { ...k, value } : k))
  const key: Keyframe = { id: crypto.randomUUID(), time: frame / fps, value, easing: 'linear' }
  return [...keys, key].sort((a, b) => a.time - b.time)
}

/** A layer with `patch` applied; animated properties also get a keyframe at `time`. */
export function patched(l: Layer, patch: Partial<Layer>, time: number, fps: number): Layer {
  const next: Layer = { ...l, ...patch }
  for (const p of PROPS) {
    const keys = l.keyframes[p], value = patch[p]
    if (value === undefined || !keys?.length) continue
    next.keyframes = { ...next.keyframes, [p]: upsert(keys, time, value, fps) }
  }
  return next
}

/** An offset copy with fresh ids. It shares the decoded image, so costs no extra image memory. */
export function copyLayer(source: Layer): Layer {
  const keyframes = Object.fromEntries(Object.entries(source.keyframes).map(([prop, keys]) => [
    prop, keys.map((k) => ({ ...k, id: crypto.randomUUID(), value: prop === 'x' || prop === 'y' ? k.value + 30 : k.value })),
  ]))
  return { ...source, id: crypto.randomUUID(), name: `${source.name} copy`, backdrop: false, locked: false, x: source.x + 30, y: source.y + 30, keyframes }
}

/** Apply fn to one property's keyframe list. Locked layers are left alone. */
const editKeys = (layers: Layer[], ref: KeyRef, fn: (keys: Keyframe[]) => Keyframe[]) =>
  layers.map((l) => l.id !== ref.layerId || l.locked ? l
    : { ...l, keyframes: { ...l.keyframes, [ref.prop]: fn(l.keyframes[ref.prop] ?? []) } })

export function makeLayer(type: LayerType): Layer {
  return {
    id: crypto.randomUUID(), type, name: 'Layer',
      x: 960, y: 540,
      width: type === 'text' ? 520 : type === 'circle' ? 300 : 400,
      height: type === 'text' ? 120 : 300,
      scale: 1, rotation: 0, opacity: 1,
      fill: { rect: '#4f8cff', circle: '#ff8a4c', text: '#ffffff', image: '#000000', adjustment: '#000000', path: '#ffffff', camera: '#000000', group: '#000000' }[type],
      text: 'Your text', fontSize: 96, fontFamily: 'Plus Jakarta Sans', fontWeight: 800, letterSpacing: -4, lineHeight: 0.92, stops: [], effects: [], closed: false, speed: 100, repeat: false, repMode: 'linear', repCopies: 6, repX: 60, repY: 40, repScale: 0, repRotate: 0, repRadius: 300, repStart: 0, repFalloff: 50, react: false, reactTarget: 'scale', reactAmount: 100, ribs: 0, visible: true, locked: false, inPoint: 0, outPoint: 10, keyframes: {}, textAnim: 'none', animBy: 'character', animDuration: 1.2, animOut: false, cursor: true, mask: 'none', motionBlur: false, matte: 'none', threeD: false, rotateX: 0, rotateY: 0, z: 0,
      stroke: false, strokeFill: true, strokeColor: '#ffffff', strokeWidth: 12, lineCap: 'round', trimStart: 0, trimEnd: 100, trimOffset: 0,
      brightness: 100, contrast: 100, saturation: 100, hue: 0, wiggle: false, wiggleFreq: 2, wiggleAmp: 20, fillType: 'solid', fill2: '#a855f7', gradientAngle: 0, parallax: 100, fillMid: '', backdrop: false, flow: false, baseColor: '#f7f5f0', blobs: [], driftSpeed: 1, grain: 0, maskScale: 100, parentId: '', points: [], smooth: false, panX: 0, panY: 0, zoom: 100, tilt: 0, blur: 0, blend: 'normal',
      shadow: false, shadowColor: '#00e5ff', shadowBlur: 20, shadowX: 0, shadowY: 0,
      textPath: '', pathOffset: 0, pathRadius: 300, pathFlip: false, autoOrient: false, counterValue: 0,
  }
}

export const useStore = create<State>()((set, get) => ({
  audio: null, past: [], future: [],
  beatMarkers: [], snapBeats: false, beatOpen: false,
  templateControls: [],
  addTemplateControl: (...controls) => set((s) => {
    const have = new Set(s.templateControls.map(controlKey))
    return { templateControls: [...s.templateControls, ...controls.filter((c) => !have.has(controlKey(c)))] }
  }),
  updateTemplateControl: (id, patch) => set((s) => ({ templateControls: s.templateControls.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
  removeTemplateControl: (id) => set((s) => ({ templateControls: s.templateControls.filter((c) => c.id !== id) })),
  reorderTemplateControl: (id, delta) => set((s) => {
    const list = [...s.templateControls], from = list.findIndex((c) => c.id === id), to = from + delta
    if (from < 0 || to < 0 || to >= list.length) return s
    list.splice(to, 0, ...list.splice(from, 1))
    return { templateControls: list }
  }),
  applyTemplateControlValue: (controlId, value) => set((s) => {
    const c = s.templateControls.find((v) => v.id === controlId)
    if (!c || !findLayer(s.layers, c.layerId)) return s
    return { layers: mapLayer(s.layers, c.layerId, (l) => withValue(l, c, value, s.currentTime)) }
  }),
  drawing: null,
  togglePathTool: () => set((s) => ({ drawing: s.drawing ? null : [], isPlaying: false, selectedId: null, selectedKey: null })),
  finishPath: (closed = false) => {
    const points = get().drawing
    set({ drawing: null })
    if (points && points.length > 1) get().add('path', { ...pathBox(points), closed, stroke: true, strokeFill: closed, ...(closed && { fill: '#ff8a4c' }) })
  },
  previewScale: 1,
  motionBlur: true,
  draft: false,
  perspective: 1000,
  toggleDraft: () => set((s) => ({ draft: !s.draft })),
  toggleMotionBlur: () => set((s) => ({ motionBlur: !s.motionBlur })),
  graphOpen: false,
  toggleGraph: () => set((s) => ({ graphOpen: !s.graphOpen })),
  extraKeys: [],
  setCurves: (refs, bezier) => set((s) => {
    let layers = s.layers
    for (const ref of refs) {
      const time = layers.find((l) => l.id === ref.layerId)?.keyframes[ref.prop]?.find((k) => k.id === ref.id)?.time
      if (time === undefined) continue
      // Position X and Y on the same frame share one curve, so motion paths don't bend by accident
      const props: Prop[] = ref.prop === 'x' || ref.prop === 'y' ? ['x', 'y'] : [ref.prop]
      for (const prop of props)
        layers = editKeys(layers, { ...ref, prop }, (keys) => keys.map((k) =>
          frameOf(k.time, s.fps) === frameOf(time, s.fps) ? { ...k, bezier: [...bezier] } : k))
    }
    return { layers }
  }),
  width: 1920, height: 1080,
  setParent: (id, parentId) => set((s) => {
    if (parentId && isDescendant(s.layers, parentId, id)) return s // would make a loop
    return { layers: s.layers.map((l) => l.id === id && !l.locked ? reparent(l, parentId, s.layers, s.currentTime) : l) }
  }),
  togglePreview: () => set((s) => ({ previewScale: s.previewScale === 1 ? 0.5 : 1 })),
  duplicate: (id) => set((s) => {
    const index = s.layers.findIndex((l) => l.id === id)
    if (index < 0) return s
    const source = s.layers[index]
    const copy = copyLayer(source)
    return { layers: s.layers.toSpliced(index + 1, 0, copy), selectedId: copy.id, selectedKey: null }
  }),
  setAudio: (audio) => set((s) => {
    if (s.audio?.url) URL.revokeObjectURL(s.audio.url)
    // relinking a saved project keeps its markers; replacing or removing a loaded track drops them
    return { audio, ...((!audio || s.audio?.url) && { beatMarkers: [] }) }
  }),
  addImage: (img, name) => {
    const k = Math.min(1, (get().width * 2) / 3 / img.naturalWidth, (get().height * 2) / 3 / img.naturalHeight)
    get().add('image', { img, name, width: img.naturalWidth * k, height: img.naturalHeight * k })
  },
  duration: 10, fps: 30, isPlaying: false,
  setTime: (t) => set((s) => ({ currentTime: Math.min(s.duration - 1 / s.fps, Math.max(0, t)) })),
  setPlaying: (isPlaying) => set((s) => ({
    isPlaying, // pausing lands on a whole frame
    currentTime: isPlaying ? s.currentTime : Math.floor(s.currentTime * s.fps + 1e-6) / s.fps,
  })),
  selectedKey: null,
  selectKey: (key, additive) => set((s) => {
    let selectedKey = key, extraKeys: KeyRef[] = []
    if (additive && key && s.selectedKey) {
      const all = [s.selectedKey, ...s.extraKeys]
      const next = all.some((k) => k.id === key.id) ? all.filter((k) => k.id !== key.id) : [key, ...all]
      ;[selectedKey = null, ...extraKeys] = next
    }
    return { selectedKey, extraKeys, selectedId: selectedKey?.layerId ?? s.selectedId }
  }),
  toggleStopwatch: (layerId, props) => set((s) => ({
    selectedKey: null,
    layers: s.layers.map((l) => {
      if (l.id !== layerId || l.locked) return l
      const now = getAnimatedLayerState({ ...l, expressions: undefined }, s.currentTime)
      const on = props.some((p) => l.keyframes[p]?.length)
      const next = { ...l, keyframes: { ...l.keyframes } }
      for (const p of props) {
        if (on) { next[p] = now[p]; delete next.keyframes[p] } // keep the current value
        else next.keyframes[p] = upsert([], s.currentTime, l[p], s.fps)
      }
      return next
    }),
  })),
  moveKey: (ref, time) => set((s) => ({
    layers: editKeys(s.layers, ref, (keys) => keys
      .map((k) => (k.id === ref.id ? { ...k, time } : k)).sort((a, b) => a.time - b.time)),
  })),
  dropKey: (ref) => set((s) => ({
    layers: editKeys(s.layers, ref, (keys) => {
      const moved = keys.find((k) => k.id === ref.id)
      return moved ? keys.filter((k) => k === moved || frameOf(k.time, s.fps) !== frameOf(moved.time, s.fps)) : keys
    }),
  })),
  removeKey: (ref) => set((s) => ({
    selectedKey: null,
    layers: editKeys(s.layers, ref, (keys) => {
      return keys.filter((k) => k.id !== ref.id)
    }).map((l) => {
      // removing the last key keeps its value as the static one
      const old = s.layers.find((o) => o.id === l.id)!.keyframes[ref.prop]
      return l.id === ref.layerId && old?.length === 1 && !l.keyframes[ref.prop]?.length
        ? { ...l, [ref.prop]: old[0].value } : l
    }),
  })),
  cycleEasing: (ref) => set((s) => ({
    layers: editKeys(s.layers, ref, (keys) => keys.map((k) => k.id === ref.id
      ? { ...k, bezier: undefined, easing: EASINGS[(EASINGS.indexOf(k.easing) + 1) % EASINGS.length] } : k)),
  })),
  layers: [], selectedId: null, currentTime: 0,
  add: (type, extra) => set((s) => {
    const n = s.layers.filter((l) => l.type === type).length + 1
    const offset = (s.layers.length % 8) * 40
    const layer: Layer = {
      ...makeLayer(type),
      name: `${{ rect: 'Rectangle', circle: 'Circle', text: 'Text', image: 'Image', adjustment: 'Adjustment', path: 'Path', camera: 'Camera', group: 'Group' }[type]} ${n}`,
      x: s.width / 2 + offset, y: s.height / 2 + offset, outPoint: s.duration,
      // adjustment layers cover the whole frame
      ...(type === 'adjustment' && { x: s.width / 2, y: s.height / 2, width: s.width, height: s.height }),
      ...(type === 'camera' && { x: s.width / 2, y: s.height / 2 }),
      ...extra,
    }
    return { layers: [...s.layers, layer], selectedId: layer.id }
  }),
  update: (id, patch) => set((s) => ({ layers: s.layers.map((l) => (l.id === id ? patched(l, patch, s.currentTime, s.fps) : l)) })),
  remove: (id) => set((s) => {
    return {
    // children are unparented in place
      layers: s.layers.filter((l) => l.id !== id).map((l) => l.parentId === id ? reparent(l, '', s.layers, s.currentTime) : l),
    selectedId: s.selectedId === id ? null : s.selectedId,
      selectedKey: s.selectedKey?.layerId === id ? null : s.selectedKey,
    }
  }),
  move: (fromId, toId) => set((s) => {
    const layers = [...s.layers]
    const from = layers.findIndex((l) => l.id === fromId)
    const to = layers.findIndex((l) => l.id === toId)
    if (from < 0 || to < 0) return s
    if ([layers[from], layers[to]].some((l) => l.backdrop && l.locked)) return s // stays at the bottom
    layers.splice(to, 0, ...layers.splice(from, 1))
    return { layers }
  }),
  selectedLayerIds: [], anchorId: null,
  select: (selectedId) => set({ selectedId, selectedLayerIds: selectedId ? [selectedId] : [], anchorId: selectedId }),
}))
