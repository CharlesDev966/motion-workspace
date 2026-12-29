import { Circle, Copy, Image, Eye, EyeOff, GripVertical, Lock, Square, Trash2, Type, Unlock, Wind, SlidersHorizontal } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { importImage } from './media'
import { isDescendant } from './transform'
import { useStore, type Matte } from './store'

const icons = { rect: Square, circle: Circle, text: Type, image: Image, adjustment: SlidersHorizontal }

export default function Layers() {
  const { layers, selectedId, select, update, remove, move, duplicate, setParent } = useStore(useShallow((s) => ({
    layers: s.layers, selectedId: s.selectedId, select: s.select, update: s.update, remove: s.remove, duplicate: s.duplicate, setParent: s.setParent, move: s.move,
  })))
  return (
    <aside className="min-h-0 overflow-y-auto border-r border-[#2a2a2a] bg-[#1e1e1e]">
      <h2 className="border-b border-[#2a2a2a] px-3 py-2 font-semibold">Layers</h2>
      {!layers.length && <p className="p-3 text-neutral-500">Add a shape or text from the toolbar.</p>}
      <ul>
        {[...layers].reverse().map((l) => {
          const Icon = icons[l.type]
          return (
            <li key={l.id} draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), l.id) }}
              onClick={() => select(l.id)}
              className={`flex cursor-pointer flex-wrap items-center gap-2 border-b border-[#2a2a2a] px-2 py-1.5 ${l.id === selectedId ? 'bg-[#2d3a4d]' : 'hover:bg-[#262626]'}`}>
              <GripVertical size={12} className="text-neutral-600" />
              <button aria-label="Toggle visibility" onClick={(e) => { e.stopPropagation(); update(l.id, { visible: !l.visible }) }}>
                {l.visible ? <Eye size={14} /> : <EyeOff size={14} className="text-neutral-600" />}
              </button>
              <button aria-label="Toggle lock" onClick={(e) => { e.stopPropagation(); update(l.id, { locked: !l.locked }) }}>
                {l.locked ? <Lock size={14} className="text-amber-400" /> : <Unlock size={14} className="text-neutral-600" />}
              </button>
              <Icon size={13} />
              <button className="flex-1 truncate text-left">{l.name}</button>
              {l.type === 'image' && !l.img && (
                <label onClick={(e) => e.stopPropagation()} className="cursor-pointer rounded bg-amber-500/20 px-1.5 text-[10px] text-amber-300">
                  Relink File
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void importImage(file, l.id)
                  }} />
                </label>
              )}
              <button aria-label="Duplicate layer" title="Duplicate (Ctrl+D)" className="hover:text-sky-400" onClick={(e) => { e.stopPropagation(); duplicate(l.id) }}>
                <Copy size={14} />
              </button>
              <button aria-label="Delete layer" className="hover:text-red-400" onClick={(e) => { e.stopPropagation(); remove(l.id) }}>
                <Trash2 size={14} />
              </button>
              <div className="flex basis-full items-center gap-1 pl-5" onClick={(e) => e.stopPropagation()}>
              <button aria-label="Toggle motion blur" aria-pressed={l.motionBlur} title="Motion blur" disabled={l.locked}
                onClick={() => update(l.id, { motionBlur: !l.motionBlur })}>
                <Wind size={13} className={l.motionBlur ? 'text-sky-400' : 'text-neutral-600'} />
              </button>
              <label className="flex min-w-0 flex-1 items-center gap-1 text-[10px] text-neutral-500">
                Parent
                <select value={l.parentId} disabled={l.locked} onChange={(e) => setParent(l.id, e.target.value)}
                  className="min-w-0 flex-1 rounded border border-[#2a2a2a] bg-[#121212] text-neutral-300">
                  <option value="">None</option>
                  {layers.filter((p) => !isDescendant(layers, p.id, l.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              </div>
              {l.type !== 'adjustment' && <label className="flex basis-full items-center gap-1 pl-5 text-[10px] text-neutral-500" onClick={(e) => e.stopPropagation()}>
                Track Matte
                <select value={l.matte} disabled={l.locked || layers.at(-1)?.id === l.id} onChange={(e) => update(l.id, { matte: e.target.value as Matte })}
                  className="min-w-0 flex-1 rounded border border-[#2a2a2a] bg-[#121212] text-neutral-300 disabled:opacity-40">
                  <option value="none">None</option><option value="alpha">Alpha Matte Above</option><option value="inverted">Alpha Inverted Above</option>
                </select>
              </label>}
              {(layers[layers.indexOf(l) - 1]?.matte ?? 'none') !== 'none' && <span className="basis-full pl-5 text-[10px] text-sky-400">Matte for the layer below</span>}
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
