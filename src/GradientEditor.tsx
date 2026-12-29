import type { Layer } from './store'

const small = 'rounded border border-[#2a2a2a] px-2 py-0.5 hover:bg-[#2a2a2a] disabled:opacity-40'

export function Range({ label, value, min, max, step = 1, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-neutral-400">{label}</span>
      <input type="range" className="min-w-0 flex-1 accent-sky-500" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="w-10 text-right tabular-nums">{Math.round(value * 100) / 100}</span>
    </label>
  )
}

function Head({ title, color, onColor, onRemove }: { title: string; color: string; onColor: (c: string) => void; onRemove?: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-neutral-400">{title}</span>
      <input type="color" aria-label={`${title} color`} value={color} onChange={(e) => onColor(e.target.value)} className="h-6 min-w-0 flex-1 bg-transparent" />
      <button type="button" className={small} disabled={!onRemove} onClick={onRemove}>Remove</button>
    </div>
  )
}

export default function GradientEditor({ layer, set }: { layer: Layer; set: (patch: Partial<Layer>) => void }) {
  if (layer.fillType === 'mesh') {
    const blobs = layer.blobs
    return (
      <>
        <Head title="Base" color={layer.baseColor} onColor={(baseColor) => set({ baseColor })} />
        {blobs.map((b, i) => {
          const edit = (change: Partial<typeof b>) => set({ blobs: blobs.map((o, j) => (j === i ? { ...o, ...change } : o)) })
          return (
            <div key={i} className="space-y-1 border-t border-[#2a2a2a] pt-1">
              <Head title={`${b.hard ? 'Orb' : 'Aura'} ${i + 1}`} color={b.color} onColor={(color) => edit({ color })}
                onRemove={blobs.length > 1 ? () => set({ blobs: blobs.filter((_, j) => j !== i) }) : undefined} />
              <Range label="X" value={b.x} min={-0.6} max={0.6} step={0.01} onChange={(x) => edit({ x })} />
              <Range label="Y" value={b.y} min={-0.6} max={0.6} step={0.01} onChange={(y) => edit({ y })} />
              <Range label="Size" value={b.radius} min={0.05} max={0.75} step={0.01} onChange={(radius) => edit({ radius })} />
            </div>
          )
        })}
        <button type="button" className={small} disabled={blobs.length >= 8}
          onClick={() => set({ blobs: [...blobs, { color: blobs.at(-1)?.color ?? '#ff6a13', x: 0, y: 0, radius: 0.35 }] })}>+ Add Color Stop</button>
        <Range label="Fluted ribs" value={layer.ribs} min={0} max={40} onChange={(ribs) => set({ ribs })} />
      </>
    )
  }
  const stops = layer.stops.length > 1 ? layer.stops
    : [{ color: layer.fill, pos: 0 }, ...(layer.fillMid ? [{ color: layer.fillMid, pos: 0.5 }] : []), { color: layer.fill2, pos: 1 }]
  // fill and fill2 follow the end stops, for anything that reads just two colours
  const save = (next: typeof stops) => {
    const sorted = [...next].sort((a, b) => a.pos - b.pos)
    set({ stops: next, fill: sorted[0].color, fill2: sorted.at(-1)!.color, fillMid: '' })
  }
  return (
    <>
      {stops.map((s, i) => {
        const edit = (change: Partial<typeof s>) => save(stops.map((o, j) => (j === i ? { ...o, ...change } : o)))
        return (
          <div key={i} className="space-y-1">
            <Head title={`Stop ${i + 1}`} color={s.color} onColor={(color) => edit({ color })}
              onRemove={stops.length > 2 ? () => save(stops.filter((_, j) => j !== i)) : undefined} />
            <Range label="Position %" value={Math.round(s.pos * 100)} min={0} max={100} onChange={(v) => edit({ pos: v / 100 })} />
          </div>
        )
      })}
      <button type="button" className={small} disabled={stops.length >= 8}
        onClick={() => save([...stops, { color: stops.at(-1)!.color, pos: 0.5 }])}>+ Add Color Stop</button>
    </>
  )
}
