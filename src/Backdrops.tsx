import { useRef, useState } from 'react'
import { Palette } from 'lucide-react'
import { useStore, type Layer } from './store'
import type { Blob_ } from './mesh'
import { EDITORIAL, MESHES, PRESETS, applyBackdrop, findBackdrop } from './backdrops'

const swatch = 'group rounded text-left text-[11px] text-neutral-400 hover:text-white aria-pressed:text-sky-400'
const chip = 'block aspect-video rounded ring-1 ring-white/10 group-hover:ring-white/50 group-aria-pressed:ring-2 group-aria-pressed:ring-sky-400'

/** A CSS likeness of a mesh, for its swatch (swatches are 16:9, hence the 1.78). */
const preview = ({ baseColor, blobs }: { baseColor: string; blobs: Blob_[] }) => [...blobs].reverse().map((b) =>
  b.hard ? `radial-gradient(circle at ${50 + b.x * 100}% ${50 + b.y * 100}%, ${b.color} ${b.radius * 80}%, ${b.color}00 ${b.radius * 100}%)` : `radial-gradient(${b.radius * 100}% ${b.radius * 178}% at ${50 + b.x * 100}% ${50 + b.y * 100}%, ${b.color} 0%, ${b.color}e6 25%, ${b.color}99 50%, ${b.color}38 75%, ${b.color}00 100%)`,
).concat(baseColor).join(', ')

function Range({ label, show, onChange, ...input }: {
  label: string; show: string; value: number; min: number; max: number; step: number; disabled: boolean; onChange: (v: number) => void
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="w-20 text-neutral-400">{label}</span>
      <input type="range" {...input} className="min-w-0 flex-1 accent-sky-500 disabled:opacity-40" onChange={(e) => onChange(Number(e.target.value))} />
      <span className="w-10 text-right tabular-nums">{show}</span>
    </label>
  )
}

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
  const speed = backdrop?.driftSpeed ?? 1
  const patch = (change: Partial<Layer>) => { if (backdrop) useStore.getState().update(backdrop.id, change) }
  const setFlow = (on: boolean) => {
    setWanted(on)
    patch({ flow: on })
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
            className="fixed z-40 max-h-[80vh] w-80 space-y-2 overflow-y-auto rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-2 shadow-xl">
            <div className="grid grid-cols-2 gap-2">
              {EDITORIAL.map(({ name, look }) => {
                const css = look.stops
                  ? `linear-gradient(150deg, ${look.stops.map((s) => `${s.color} ${s.pos * 100}%`).join()})`
                  : (look.ribs ? 'repeating-linear-gradient(#0006 0 3px, #fff1 3px 6px), ' : '') + preview({ baseColor: look.baseColor!, blobs: look.blobs! })
                return (
                  <button key={name} onClick={() => applyBackdrop(look, flow)} className={swatch}>
                    <span className={chip} style={{ background: css }} />
                    <span className="block truncate pt-1">{name}</span>
                  </button>
                )
              })}
              {MESHES.map(({ name, ...look }) => {
                const current = backdrop?.fillType === 'mesh' && backdrop.baseColor === look.baseColor
                  && backdrop.blobs.map((b) => b.color).join() === look.blobs.map((b) => b.color).join()
                return (
                  <button key={name} onClick={() => applyBackdrop({ ...look, fillType: 'mesh' }, flow)} aria-pressed={current} className={swatch}>
                    <span className={chip} style={{ background: preview(look) }} />
                    <span className="block truncate pt-1">{name}</span>
                  </button>
                )
              })}
            </div>
            <div className="space-y-1 border-t border-[#2a2a2a] pt-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={flow} onChange={(e) => setFlow(e.target.checked)} /> Animated Drift
              </label>
              <Range label="Speed" value={speed} min={0.1} max={3} step={0.1} disabled={!flow || !backdrop} show={`${speed.toFixed(1)}×`}
                onChange={(driftSpeed) => patch({ driftSpeed })} />
              <Range label="Film Grain" value={backdrop?.grain ?? 0} min={0} max={100} step={1} disabled={!backdrop} show={`${backdrop?.grain ?? 0}%`}
                onChange={(grain) => patch({ grain })} />
            </div>
            <details className="border-t border-[#2a2a2a] pt-2">
              <summary className="cursor-pointer text-neutral-400">Linear gradients</summary>
              <div className="grid grid-cols-3 gap-2 pt-2">
                {PRESETS.map((p) => {
                  const current = backdrop?.fillType === 'gradient' && backdrop.fill === p.fill && backdrop.fill2 === p.fill2
                  return (
                    <button key={p.name} aria-pressed={current} className={swatch}
                      onClick={() => applyBackdrop({ fillType: 'gradient', fill: p.fill, fillMid: p.fillMid, fill2: p.fill2, gradientAngle: p.angle }, flow)}>
                      <span className={chip} style={{ background: `linear-gradient(${p.angle + 90}deg, ${p.fill}, ${p.fillMid}, ${p.fill2})` }} />
                      <span className="block truncate pt-1">{p.name}</span>
                    </button>
                  )
                })}
              </div>
            </details>
          </div>
        </>
      )}
    </div>
  )
}
