import { useStore, makeLayer, type Layer } from './store'
import { reparent } from './transform'

export const canGroup = (l: Layer) => !['camera', 'group'].includes(l.type) && !l.backdrop && !l.locked

/** Bundle layers into one group, placed where the topmost of them was. */
export function preCompose(ids: Set<string>) {
  const { layers, width, height, duration, currentTime } = useStore.getState()
  const inside = layers.filter((l) => ids.has(l.id) && canGroup(l))
  if (inside.length < 2) return
  const chosen = new Set(inside.map((l) => l.id))
  // parent links cannot cross the group boundary
  const cut = (l: Layer, within: boolean) => l.parentId && chosen.has(l.parentId) !== within ? reparent(l, '', layers, currentTime) : l
  const group: Layer = {
    ...makeLayer('group'), name: `Group ${layers.filter((l) => l.type === 'group').length + 1}`,
    x: width / 2, y: height / 2, width, height, outPoint: duration, children: inside.map((l) => cut(l, true)),
  }
  const top = layers.indexOf(inside.at(-1)!)
  useStore.setState({
    layers: layers.flatMap((l, i) => [...(chosen.has(l.id) ? [] : [cut(l, false)]), ...(i === top ? [group] : [])]),
    selectedId: group.id, selectedKey: null,
  })
}

export function ungroup(id: string) {
  const { layers, width, height, currentTime } = useStore.getState()
  const g = layers.find((l) => l.id === id)
  if (!g?.children || g.locked) return
  const changed = g.x !== width / 2 || g.y !== height / 2 || g.scale !== 1 || g.rotation !== 0 || g.opacity !== 1 || g.threeD
    || g.effects.length > 0 || Object.keys(g.keyframes).length > 0
  if (changed && !confirm('Ungrouping removes the group’s own transform, effects and keyframes. Continue?')) return
  // fresh ids, so ungrouping a duplicated group never collides with the original
  const ids = new Map(g.children.map((c) => [c.id, crypto.randomUUID() as string]))
  const children = g.children.map((c) => ({ ...c, id: ids.get(c.id)!, parentId: ids.get(c.parentId) ?? '', textPath: ids.get(c.textPath) ?? c.textPath }))
  const rest = layers.map((l) => (l.parentId === id ? reparent(l, '', layers, currentTime) : l))
  useStore.setState({ layers: rest.flatMap((l) => (l.id === id ? children : [l])), selectedId: children.at(-1)?.id ?? null, selectedKey: null })
}
