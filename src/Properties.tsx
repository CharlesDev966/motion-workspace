import { useState } from 'react'
import { useStore } from './store'

const input = 'w-full rounded border border-[#2a2a2a] bg-[#121212] px-2 py-1 focus:border-sky-500 focus:outline-none'

function Num({ label, value, onChange, min, max, step = 1 }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number
}) {
  const [draft, setDraft] = useState<string | null>(null) // lets you type "-" or clear the field
  return (
    <label className="flex items-center gap-2">
      <span className="w-20 text-neutral-400">{label}</span>
      <input type="number" className={input} min={min} max={max} step={step}
        value={draft ?? Math.round(value * 100) / 100}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          setDraft(e.target.value)
          const v = e.target.valueAsNumber
          if (Number.isFinite(v)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)))
        }} />
    </label>
  )
}

export default function Properties() {
  const layer = useStore((s) => s.layers.find((l) => l.id === s.selectedId))
  const update = useStore((s) => s.update)
  const set = (patch: Parameters<typeof update>[1]) => layer && update(layer.id, patch)
  return (
    <aside className="min-h-0 overflow-y-auto border-l border-[#2a2a2a] bg-[#1e1e1e]">
      <h2 className="border-b border-[#2a2a2a] px-3 py-2 font-semibold">Properties</h2>
      {!layer ? <p className="p-3 text-neutral-500">Select a layer to edit it.</p> : (
        <fieldset key={layer.id} disabled={layer.locked} className="space-y-2 p-3 disabled:opacity-50">
          <h3 className="font-semibold">Transform</h3>
          <Num label="X" value={layer.x} onChange={(x) => set({ x })} />
          <Num label="Y" value={layer.y} onChange={(y) => set({ y })} />
          <Num label="Width" value={layer.width} min={1} onChange={(width) => set({ width })} />
          <Num label="Height" value={layer.height} min={1} onChange={(height) => set({ height })} />
          <Num label="Scale %" value={layer.scale * 100} min={1} onChange={(v) => set({ scale: v / 100 })} />
          <Num label="Rotation °" value={layer.rotation} onChange={(rotation) => set({ rotation })} />
          <Num label="Opacity %" value={layer.opacity * 100} min={0} max={100} onChange={(v) => set({ opacity: v / 100 })} />
          <h3 className="pt-3 font-semibold">Appearance</h3>
          <label className="flex items-center gap-2">
            <span className="w-20 text-neutral-400">Fill color</span>
            <input type="color" value={layer.fill} onChange={(e) => set({ fill: e.target.value })} className="h-7 w-full bg-transparent" />
          </label>
          {layer.type === 'text' && (
            <>
              <label className="flex items-center gap-2">
                <span className="w-20 text-neutral-400">Text</span>
                <input className={input} value={layer.text} onChange={(e) => set({ text: e.target.value })} />
              </label>
              <Num label="Font size" value={layer.fontSize} min={1} onChange={(fontSize) => set({ fontSize })} />
            </>
          )}
        </fieldset>
      )}
    </aside>
  )
}
