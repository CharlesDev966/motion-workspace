import { useRef, useState } from 'react'
import { Palette } from 'lucide-react'
import { useStore } from './store'
import { PRESETS, applyBackdrop, findBackdrop } from './backdrops'

export default function Backdrops() {
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null) // null while closed
  const [wanted, setWanted] = useState(false) // used until a backdrop exists
  const backdrop = useStore((s) => findBackdrop(s.layers))
  const flow = backdrop ? backdrop.flow : wanted

  const toggle = () => {
    if (at) return setAt(null)
    const r = button.current!.getBoundingClientRect()
    setAt({ left: Math.max(8, Math.min(r.left, innerWidth - 328)), top: r.bottom + 4 })
  }
  const setFlow = (on: boolean) => {
    setWanted(on)
    if (backdrop) useStore.getState().update(backdrop.id, { flow: on })
  }

  return (
    <div onKeyDown={(e) => e.key === 'Escape' && setAt(null)}>
      <button ref={button} onClick={toggle} aria-expanded={!!at}
        className="flex items-center gap-1.5 rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">
        <Palette size={14} /> Backdrops
      </button>
      {at && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setAt(null)} />
          <div role="dialog" aria-label="Backdrops" style={at}
            className="fixed z-40 max-h-[70vh] w-80 space-y-2 overflow-y-auto rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-2 shadow-xl">
            <div className="grid grid-cols-3 gap-2">
              {PRESETS.map((p) => {
                const current = backdrop?.fill === p.fill && backdrop.fillMid === p.fillMid && backdrop.fill2 === p.fill2
                return (
                  <button key={p.name} onClick={() => applyBackdrop(p, flow)} aria-pressed={current}
                    className="group rounded text-left text-[11px] text-neutral-400 hover:text-white aria-pressed:text-sky-400">
                    <span className="block h-14 rounded ring-1 ring-white/10 group-hover:ring-white/50 group-aria-pressed:ring-2 group-aria-pressed:ring-sky-400"
                      style={{ background: `linear-gradient(${p.angle + 90}deg, ${p.fill}, ${p.fillMid}, ${p.fill2})` }} />
                    <span className="block truncate pt-1">{p.name}</span>
                  </button>
                )
              })}
            </div>
            <label className="flex items-center gap-2 border-t border-[#2a2a2a] pt-2">
              <input type="checkbox" checked={flow} onChange={(e) => setFlow(e.target.checked)} /> Animated Aurora / Flow
            </label>
          </div>
        </>
      )}
    </div>
  )
}
