import { canGroup, preCompose, ungroup } from './group'
import { Circle, Copy, Image, Eye, EyeOff, GripVertical, Lock, Square, Trash2, Type, Unlock, Wind, Box, SlidersHorizontal, Spline, Video, Folder } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { importImage } from './media'
import { isDescendant } from './transform'
import { useStore, type Matte } from './store'

const icons = { rect: Square, circle: Circle, text: Type, image: Image, adjustment: SlidersHorizontal, path: Spline, camera: Video, group: Folder }

const pick = 'min-w-0 rounded border border-[#2a2a2a] bg-[#121212] text-neutral-300 disabled:opacity-40'

export default function Layers() {
  const { layers, selectedId, select, update, remove, move, duplicate, setParent } = useStore(useShallow((s) => ({
    layers: s.layers, selectedId: s.selectedId, select: s.select, update: s.update, remove: s.remove, duplicate: s.duplicate, setParent: s.setParent, move: s.move,
  })))
  const drawn = layers.filter((l) => l.type !== 'camera')
  const checked = useStore((s) => s.picked)
  const setChecked = (next: Set<string>) => useStore.setState({ picked: next })
  const chosen = layers.filter((l) => checked.has(l.id) && canGroup(l))
  const toggle = (id: string) => { const next = new Set(useStore.getState().picked); if (!next.delete(id)) next.add(id); setChecked(next) }
  return (
    <aside className="min-h-0 overflow-y-auto border-r border-[#2a2a2a] bg-[#1e1e1e]">
      <h2 className="border-b border-[#2a2a2a] px-3 py-2 font-semibold">Layers</h2>
      {!layers.length && <p className="p-3 text-neutral-500">Add a shape or text from the toolbar.</p>}
      {layers.length > 1 && (
        <button type="button" disabled={chosen.length < 2} onClick={() => { preCompose(checked); setChecked(new Set()) }}
          className="m-2 rounded border border-[#2a2a2a] px-2 py-1 hover:bg-[#2a2a2a] disabled:opacity-40">Pre-Compose / Group</button>
      )}
      <ul>
        {[...layers].reverse().map((l) => {
          const Icon = icons[l.type]
          return (
            <li key={l.id} draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), l.id) }}
              onClick={(e) => {
                if (!e.shiftKey) return select(l.id)
                // shift adds to the ticks, starting with the layer already selected
                const next = new Set(checked)
                if (!next.size && selectedId && selectedId !== l.id) next.add(selectedId)
                if (!next.delete(l.id)) next.add(l.id)
                setChecked(next)
              }}
              className={`flex cursor-pointer flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-[#2a2a2a] px-2 py-1 ${l.id === selectedId ? 'bg-[#2d3a4d]' : 'hover:bg-[#262626]'}`}>
              <GripVertical size={12} className="text-neutral-600" />
              <button aria-label="Toggle visibility" onClick={(e) => { e.stopPropagation(); update(l.id, { visible: !l.visible }) }}>
                {l.visible ? <Eye size={14} /> : <EyeOff size={14} className="text-neutral-600" />}
              </button>
              <button aria-label="Toggle lock" onClick={(e) => { e.stopPropagation(); update(l.id, { locked: !l.locked }) }}>
                {l.locked ? <Lock size={14} className="text-amber-400" /> : <Unlock size={14} className="text-neutral-600" />}
              </button>
              {canGroup(l) && <input type="checkbox" aria-label={`Select ${l.name} for grouping`} checked={checked.has(l.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(l.id)} />}
              <Icon size={13} />
              <button className="min-w-0 flex-1 truncate text-left">{l.name}</button>
              {l.type === 'image' && !l.img && (
                <label onClick={(e) => e.stopPropagation()} className="cursor-pointer rounded bg-amber-500/20 px-1.5 text-[10px] text-amber-300">
                  Relink File
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void importImage(file, l.id)
                  }} />
                </label>
              )}
              {l.type !== 'camera' && (drawn[drawn.indexOf(l) - 1]?.matte ?? 'none') !== 'none' && <span title="Matte for the layer below" className="text-[10px] text-sky-400">matte</span>}
              {l.type !== 'adjustment' && l.type !== 'camera' && (
                <button aria-label="Toggle motion blur" aria-pressed={l.motionBlur} title="Motion blur" disabled={l.locked}
                  onClick={(e) => { e.stopPropagation(); update(l.id, { motionBlur: !l.motionBlur }) }}>
                  <Wind size={14} className={l.motionBlur ? 'text-sky-400' : 'text-neutral-600'} />
                </button>
              )}
              {l.type !== 'adjustment' && l.type !== 'camera' && (
                <button aria-label="Toggle 3D layer" aria-pressed={l.threeD} title="3D layer" disabled={l.locked}
                  onClick={(e) => { e.stopPropagation(); update(l.id, { threeD: !l.threeD }) }}>
                  <Box size={14} className={l.threeD ? 'text-sky-400' : 'text-neutral-600'} />
                </button>
              )}
              {l.type === 'group' && (
                <button className="rounded border border-[#3a3a3a] px-1 text-[10px]" title="Expand / Ungroup" onClick={(e) => { e.stopPropagation(); ungroup(l.id) }}>Ungroup</button>
              )}
              <button aria-label="Duplicate layer" title="Duplicate (Ctrl+D)" className="hover:text-sky-400" onClick={(e) => { e.stopPropagation(); duplicate(l.id) }}>
                <Copy size={14} />
              </button>
              <button aria-label="Delete layer" className="hover:text-red-400" onClick={(e) => { e.stopPropagation(); remove(l.id) }}>
                <Trash2 size={14} />
              </button>
              {l.type !== 'adjustment' && l.type !== 'camera' && (
                <div className="grid basis-full grid-cols-2 gap-1 text-[11px]" onClick={(e) => e.stopPropagation()}>
                  <select aria-label="Parent" title="Parent" value={l.parentId} disabled={l.locked} onChange={(e) => setParent(l.id, e.target.value)} className={pick}>
                    <option value="">No parent</option>
                    {drawn.filter((p) => !isDescendant(layers, p.id, l.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <select aria-label="Track Matte" title="Track Matte" value={l.matte} disabled={l.locked || drawn.at(-1)?.id === l.id}
                    onChange={(e) => update(l.id, { matte: e.target.value as Matte })} className={pick}>
                    <option value="none">No matte</option><option value="alpha">Alpha Matte Above</option><option value="inverted">Alpha Inverted Above</option>
                  </select>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
