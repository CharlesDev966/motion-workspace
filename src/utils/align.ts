import { keyedValue } from '../animate'
import { rotate } from '../geometry'
import { patched, useStore, type Layer } from '../store'
import { parentFrame, worldState } from '../transform'
import { boxOf, isFlat, union, type Box } from './canvasSnapping'

export type Action = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom' | 'hdist' | 'vdist' | 'center'

/** Ticked layers, plus the selected one unless two or more are ticked already. */
export function selection(layers: Layer[], selectedId: string | null, picked: Set<string>) {
  const ids = new Set(picked)
  if (ids.size < 2 && selectedId) ids.add(selectedId)
  return layers.filter((l) => ids.has(l.id) && isFlat(l))
}

export function align(action: Action) {
  const { layers, selectedId, selectedLayerIds, currentTime: t, width, height, fps } = useStore.getState()
  const chosen = selection(layers, selectedId, new Set(selectedLayerIds))
  if (!chosen.length) return
  const bounds = (l: Layer, all: Layer[]) => boxOf(worldState(l, all, t))
  const items = chosen.map((l) => ({ id: l.id, box: bounds(l, layers) }))
  const comp: Box = { left: 0, right: width, top: 0, bottom: height }
  const group = union(items.map((i) => i.box))
  const ref = items.length > 1 ? group : comp
  const goal = new Map<string, { left?: number; top?: number }>()
  if (action === 'hdist' || action === 'vdist') {
    const [lo, hi, key] = action === 'hdist' ? ['left', 'right', 'left'] as const : ['top', 'bottom', 'top'] as const
    const sorted = [...items].sort((a, b) => a.box[lo] + a.box[hi] - b.box[lo] - b.box[hi])
    const size = (b: Box) => b[hi] - b[lo]
    const start = sorted[0].box[lo]
    const gap = (sorted.at(-1)!.box[hi] - start - sorted.reduce((n, i) => n + size(i.box), 0)) / (sorted.length - 1)
    let at = start
    for (const i of sorted) { goal.set(i.id, { [key]: at }); at += size(i.box) + gap }
  } else for (const { id, box: b } of items) {
    const w = b.right - b.left, h = b.bottom - b.top
    goal.set(id, {
      left: { left: ref.left, hcenter: (ref.left + ref.right - w) / 2, right: ref.right - w,
        center: b.left + (width - group.left - group.right) / 2 }[action as 'left'],
      top: { top: ref.top, vcenter: (ref.top + ref.bottom - h) / 2, bottom: ref.bottom - h,
        center: b.top + (height - group.top - group.bottom) / 2 }[action as 'top'],
    })
  }
  // parents move first, so a child is measured after it has been carried along
  const depth = (l?: Layer): number => (l?.parentId ? 1 + depth(layers.find((p) => p.id === l.parentId)) : 0)
  let next = layers
  for (const { id } of [...chosen].sort((a, b) => depth(a) - depth(b))) {
    const l = next.find((v) => v.id === id)!
    if (l.locked) continue
    const box = bounds(l, next), to = goal.get(id)!
    const frame = parentFrame(l, next, t)
    const d = rotate({ x: (to.left ?? box.left) - box.left, y: (to.top ?? box.top) - box.top }, -frame.rotation)
    const patch: Partial<Layer> = {}
    for (const p of ['x', 'y'] as const) {
      const delta = d[p] / (frame.scale || 1)
      if (Math.abs(delta) > 1e-6) patch[p] = keyedValue(l, p, t) + delta
    }
    next = next.map((v) => (v === l ? patched(v, patch, t, fps) : v))
  }
  if (next.some((l, i) => l !== layers[i] && (l.x !== layers[i].x || l.y !== layers[i].y || l.keyframes !== layers[i].keyframes)))
    useStore.setState({ layers: next }) // one state change = one undo step
}
