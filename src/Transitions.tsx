import { useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useStore } from './store'
import { CATEGORIES, applyTransition, canTransition, cutBetween } from './transitions'

const field = 'min-w-0 flex-1 rounded border border-[#2a2a2a] bg-[#121212] px-1 py-0.5'

function Menu({ at, onClose }: { at: { left: number; bottom: number }; onClose: () => void }) {
  const { layers, selectedId, currentTime, fps } = useStore(useShallow((s) => ({ layers: s.layers, selectedId: s.selectedId, currentTime: s.currentTime, fps: s.fps })))
  const [picked, setPicked] = useState<{ from?: string; to?: string }>({})
  const [length, setLength] = useState(1)
  const [problem, setProblem] = useState('')
  const usable = layers.filter(canTransition)
  const selected = usable.find((l) => l.id === selectedId)
  // if another layer already hands over to the selected one, keep that direction
  const before = selected && usable.find((l) => l !== selected && l.inPoint < selected.inPoint && Math.abs(l.outPoint - selected.inPoint) <= 1.5)
  const from = usable.find((l) => l.id === picked.from) ?? before ?? selected ?? usable[0]
  // by default, go to whichever other layer starts closest to where this one ends
  const to = usable.find((l) => l.id === picked.to && l !== from)
    ?? (before && from === before ? selected : undefined)
    ?? usable.filter((l) => l !== from).sort((a, b) => Math.abs(a.inPoint - from.outPoint) - Math.abs(b.inPoint - from.outPoint))[0]

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div role="dialog" aria-label="Transitions" style={at} onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="fixed z-40 max-h-[65vh] w-80 space-y-2 overflow-y-auto rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-2 shadow-xl">
        {!to ? <p className="text-neutral-400">Add two layers to put a transition between them.</p> : (
          <>
            {(['from', 'to'] as const).map((side) => (
              <label key={side} className="flex items-center gap-2">
                <span className="w-10 text-neutral-400">{side === 'from' ? 'From' : 'To'}</span>
                <select className={field} value={(side === 'from' ? from : to).id}
                  onChange={(e) => { setPicked({ from: from.id, to: to.id, [side]: e.target.value }); setProblem('') }}>
                  {[...usable].reverse().map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
            ))}
            <label className="flex items-center gap-2">
              <span className="w-10 text-neutral-400">Length</span>
              <select className={field} value={length} onChange={(e) => setLength(Number(e.target.value))}>
                {[0.5, 1, 1.5].map((s) => <option key={s} value={s}>{s}s</option>)}
              </select>
              <span className="tabular-nums text-neutral-400">cut at {cutBetween(from, to, currentTime, fps).toFixed(2)}s</span>
            </label>
            {problem && <p role="alert" className="text-amber-300">{problem}</p>}
            {CATEGORIES.map(([title, presets]) => (
              <div key={title} role="group" aria-label={title} className="border-t border-[#2a2a2a] pt-1">
                <h3 className="px-2 py-1 font-semibold">{title}</h3>
                {presets.map((name) => (
                  <button key={name} className="block w-full rounded px-2 py-1 text-left hover:bg-[#2a2a2a]"
                    onClick={() => {
                      const failed = applyTransition(name, from.id, to.id, length)
                      if (failed) return setProblem(failed)
                      setPicked({ from: from.id, to: to.id })
                      onClose()
                    }}>
                    {name}
                  </button>
                ))}
              </div>
            ))}
          </>
        )}
      </div>
    </>
  )
}

export default function Transitions() {
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<{ left: number; bottom: number } | null>(null)
  return (
    <>
      <button ref={button} aria-expanded={!!at}
        className="flex items-center gap-1.5 rounded border border-[#2a2a2a] px-2 py-0.5 hover:bg-[#2a2a2a]"
        onClick={() => { // the timeline is at the bottom, so the menu opens upwards
          const r = button.current!.getBoundingClientRect()
          setAt({ left: r.left, bottom: innerHeight - r.top + 4 })
        }}>
        <Sparkles size={14} /> Transitions
      </button>
      {at && <Menu at={at} onClose={() => setAt(null)} />}
    </>
  )
}
