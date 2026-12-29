import { useEffect } from 'react'
import { useStore } from './store'
import { canSketch, cancelSketch, useSketch } from './utils/motionSketch'

const field = 'rounded border border-[#2a2a2a] bg-[#121212] px-1 py-0.5'

export default function MotionSketch() {
  const selectedId = useStore((s) => s.selectedId)
  const eligible = useStore((s) => canSketch(s.layers.find((l) => l.id === s.selectedId)))
  const { open, armed, recording, speed, smoothing, orient } = useSketch()

  // switching or deselecting the layer drops an armed or running capture
  useEffect(() => cancelSketch, [selectedId, eligible])

  useEffect(() => {
    if (!armed && !recording) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && !recording) return
      e.preventDefault()
      e.stopPropagation() // no other shortcut may run while recording
      if (e.key === 'Escape') cancelSketch()
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  }, [armed, recording])

  if (!eligible) return null
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 self-center rounded-2xl border border-[#2a2a2a] bg-[#1e1e1e] px-3 py-1">
      <button aria-pressed={open} className={open ? 'text-sky-400' : ''}
        onClick={() => { cancelSketch(); useSketch.setState({ open: !open }) }}>
        Motion Sketch
      </button>
      {open && (
        <fieldset disabled={recording} className="flex flex-wrap items-center gap-2">
          <label>Speed <select className={field} value={speed} onChange={(e) => useSketch.setState({ speed: Number(e.target.value) })}>
            <option value={0.5}>50%</option><option value={1}>100%</option><option value={2}>200%</option>
          </select></label>
          <label className="flex items-center gap-1">Smoothing
            <input type="range" min={0} max={10} value={smoothing} className="w-20 accent-sky-500"
              onChange={(e) => useSketch.setState({ smoothing: Number(e.target.value) })} />
            <span className="w-4 tabular-nums">{smoothing}</span>
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={orient} onChange={(e) => useSketch.setState({ orient: e.target.checked })} /> Auto-Orient
          </label>
          <button className={`rounded px-2 py-0.5 text-white ${armed || recording ? 'bg-rose-600' : 'bg-sky-600'}`}
            onClick={(e) => { e.currentTarget.blur(); useSketch.setState({ armed: !armed }) }}>
            {recording ? 'Recording…' : armed ? 'Disarm' : 'Record'}
          </button>
        </fieldset>
      )}
      {(armed || recording) && (
        <span role="status" className="text-rose-300">
          {recording ? '● Release to finish, Esc to cancel' : 'Click & drag on canvas to record motion...'}
        </span>
      )}
    </div>
  )
}
