import { useStore, copyLayer, type Layer } from './store'
import { reparent } from './transform'
import { newStep } from './history'

type Mods = { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }
export type Edge = 'move' | 'in' | 'out'
export type StaggerMode = 'down' | 'up' | 'center' | 'random'
const get = useStore.getState

// keep the list in step with code that only sets selectedId, and drop ids that no longer exist
useStore.subscribe((s, p) => {
  if (s.layers === p.layers && s.selectedId === p.selectedId) return
  let ids = s.selectedLayerIds
  if (s.selectedId !== p.selectedId && ids === p.selectedLayerIds && !(s.selectedId && ids.includes(s.selectedId)))
    ids = s.selectedId ? [s.selectedId] : []
  if (s.layers !== p.layers && ids.some((id) => !s.layers.some((l) => l.id === id))) ids = ids.filter((id) => s.layers.some((l) => l.id === id))
  if (ids !== s.selectedLayerIds) useStore.setState({ selectedLayerIds: ids })
})

export function clickLayer(id: string, e: Mods) {
  const { layers, selectedLayerIds: ids, anchorId, selectedId, select } = get()
  if (e.shiftKey) {
    const order = layers.map((l) => l.id)
    const a = order.indexOf(anchorId ?? selectedId ?? id), b = order.indexOf(id)
    const range = order.slice(Math.min(a < 0 ? b : a, b), Math.max(a, b) + 1)
    useStore.setState({ selectedLayerIds: range, selectedId: id, selectedKey: null })
  } else if (e.ctrlKey || e.metaKey) {
    const next = ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]
    useStore.setState({ selectedLayerIds: next, selectedId: next.includes(id) ? id : next.at(-1) ?? null, anchorId: id, selectedKey: null })
  } else select(id)
}

export function selectAll() {
  const ids = get().layers.filter((l) => !l.locked).map((l) => l.id)
  useStore.setState({ selectedLayerIds: ids, selectedId: ids.at(-1) ?? null, selectedKey: null })
}

/** Selected, unlocked layers, top of the list first. */
const chosen = () => get().layers.filter((l) => !l.locked && get().selectedLayerIds.includes(l.id)).reverse()

/** Move a layer in time with its keyframes. Group children live on the group's clock, so they move too. */
function slide(l: Layer, d: number): Layer {
  const keyframes = Object.fromEntries(Object.entries(l.keyframes).map(([p, keys]) => [p, keys.map((k) => ({ ...k, time: k.time + d }))]))
  return { ...l, inPoint: l.inPoint + d, outPoint: l.outPoint + d, keyframes, ...(l.children && { children: l.children.map((c) => slide(c, d)) }) }
}

/** Slide to a new in point, clipping whatever falls outside the composition. */
function place(l: Layer, start: number, length = l.outPoint - l.inPoint): Layer {
  const { fps, duration } = get(), frame = 1 / fps
  const at = Math.round(start * fps) / fps
  const moved = slide(l, at - l.inPoint)
  const inPoint = Math.min(duration - frame, Math.max(0, at))
  return { ...moved, inPoint, outPoint: Math.max(inPoint + frame, Math.min(duration, Math.round((at + length) * fps) / fps)) }
}

/** One setState per action, so each is one undo step. */
const commit = (next: Map<string, Layer>) => {
  if (!next.size) return
  newStep() // a drag still merges, because history groups it by pointer press
  useStore.setState({ layers: get().layers.map((l) => next.get(l.id) ?? l), selectedKey: null })
}

/** Drag the selection by `delta` seconds, always measured from the layers as they were at pointer down. */
export function dragSelection(from: Layer[], edge: Edge, delta: number) {
  const { fps, duration } = get(), frame = 1 / fps
  const lo = edge === 'out' ? frame - Math.min(...from.map((l) => l.outPoint - l.inPoint)) : -Math.min(...from.map((l) => l.inPoint))
  const hi = edge === 'in' ? Math.min(...from.map((l) => l.outPoint - l.inPoint)) - frame : duration - Math.max(...from.map((l) => l.outPoint))
  const d = Math.min(hi, Math.max(lo, delta))
  commit(new Map(from.map((l) => [l.id, edge === 'move' ? slide(l, d) : edge === 'in' ? { ...l, inPoint: l.inPoint + d } : { ...l, outPoint: l.outPoint + d }])))
}

export function stagger(step: number, mode: StaggerMode) {
  const list = chosen(), n = list.length
  if (!n) return
  const base = Math.min(...list.map((l) => l.inPoint)), mid = (n - 1) / 2
  const offset = (i: number) => mode === 'down' ? i * step : mode === 'up' ? (n - 1 - i) * step
    : mode === 'center' ? Math.floor(Math.abs(i - mid)) * step : Math.random() * (n - 1) * step
  commit(new Map(list.map((l, i) => [l.id, place(l, base + offset(i))])))
}

/** Back to back, top layer first. Lengths shrink evenly if they would not fit. */
export function sequence() {
  const list = chosen()
  if (!list.length) return
  const { duration } = get()
  let at = Math.min(...list.map((l) => l.inPoint))
  const total = list.reduce((n, l) => n + l.outPoint - l.inPoint, 0)
  const fit = Math.min(1, (duration - at) / total)
  const next = new Map<string, Layer>()
  for (const l of list) {
    const placed = place(l, at, (l.outPoint - l.inPoint) * fit)
    next.set(l.id, placed)
    at = placed.outPoint
  }
  commit(next)
}

export function alignToPlayhead(edge: 'in' | 'out') {
  const t = get().currentTime
  commit(new Map(chosen().map((l) => [l.id, place(l, edge === 'in' ? t : t - (l.outPoint - l.inPoint))])))
}

export function bulkDelete() {
  const { layers, currentTime } = get(), gone = new Set(chosen().map((l) => l.id))
  if (!gone.size) return
  useStore.setState({
    layers: layers.filter((l) => !gone.has(l.id)).map((l) => (gone.has(l.parentId) ? reparent(l, '', layers, currentTime) : l)),
    selectedId: null, selectedLayerIds: [], selectedKey: null,
  })
}

export function bulkDuplicate() {
  const copies = new Map(chosen().map((l) => [l.id, copyLayer(l)]))
  if (!copies.size) return
  // parents copied together stay linked to each other
  for (const c of copies.values()) c.parentId = copies.get(c.parentId)?.id ?? c.parentId
  const ids = [...copies.values()].map((c) => c.id)
  useStore.setState({
    layers: get().layers.flatMap((l) => (copies.has(l.id) ? [l, copies.get(l.id)!] : [l])),
    selectedLayerIds: ids, selectedId: ids[0], selectedKey: null,
  })
}
