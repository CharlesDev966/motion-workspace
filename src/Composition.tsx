import { useState } from 'react'
import { setComposition } from './history'
import { useStore } from './store'

const presets = [['16:9 YouTube', 1920, 1080], ['9:16 Reels / TikTok', 1080, 1920], ['1:1 Square', 1080, 1080], ['4:5 Portrait', 1080, 1350]] as const
const field = 'w-full rounded border border-[#2a2a2a] bg-[#121212] px-2 py-1'

export default function Composition() {
  const [open, setOpen] = useState(false)
  const { width, height, fps, duration } = useStore.getState()
  useStore((s) => `${s.width}x${s.height},${s.fps},${s.duration}`)
  return (
    <div className="relative ml-auto">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="rounded px-2 py-1 text-neutral-300 hover:bg-[#2a2a2a]">
        Composition: {width}x{height}, {fps}fps, {duration}s ▾
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-40 mt-1 w-60 space-y-1 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-2 shadow-xl"
            onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
            {presets.map(([name, w, h]) => (
              <button key={name} onClick={() => { setComposition(w, h, duration); setOpen(false) }}
                className={`flex w-full justify-between rounded px-2 py-1.5 hover:bg-[#2a2a2a] ${w === width && h === height ? 'bg-[#2d3a4d]' : ''}`}>
                <span>{name}</span><span className="text-neutral-500">{w}×{h}</span>
              </button>
            ))}
            <form key={`${width}x${height}x${duration}`} className="space-y-1 border-t border-[#2a2a2a] pt-2"
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                setComposition(Number(data.get('w')), Number(data.get('h')), Number(data.get('d')))
                setOpen(false)
              }}>
              <div className="flex gap-1">
                <label className="flex-1">Width<input name="w" type="number" min={16} max={3840} step={2} required defaultValue={width} className={field} /></label>
                <label className="flex-1">Height<input name="h" type="number" min={16} max={3840} step={2} required defaultValue={height} className={field} /></label>
              </div>
              <label className="block">Duration
                <select name="d" defaultValue={duration} className={field}>
                  {[...new Set([5, 10, 15, 30, duration])].map((d) => <option key={d} value={d}>{d}s</option>)}
                </select>
              </label>
              <button className="w-full rounded bg-sky-600 py-1.5 text-white hover:bg-sky-500">Apply</button>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
