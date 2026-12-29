import { PinButton } from './TemplatePanel'
import { useState } from 'react'
import { Timer } from 'lucide-react'
import { useStore, type Layer } from './store'
import { textBox } from './fonts'
import { counterBox, DEFAULT_COUNTER, type Counter } from './counter'
import type { Keyframe } from './animate'

const input = 'w-full min-w-0 rounded border border-[#2a2a2a] bg-[#121212] px-2 py-0.5 focus:border-sky-500 focus:outline-none'
const PRESET_SECONDS = 1.5

/** Apply a change and resize the box to suit the largest number it will now show, as one undo step. */
function apply(id: string, patch: Partial<Layer>) {
  const { layers, update } = useStore.getState()
  const l = layers.find((o) => o.id === id)
  if (!l) return
  const next = { ...l, ...patch }
  update(id, { ...patch, ...(next.counter?.enabled ? counterBox(next) : textBox(next)) })
}

/** Count from 0 to the current end value, easing out, starting at the layer's in point. */
function countUp(id: string) {
  const { layers, duration, fps } = useStore.getState()
  const l = layers.find((o) => o.id === id)
  if (!l || l.locked) return
  const to = l.keyframes.counterValue?.at(-1)?.value ?? (l.counterValue || 100)
  const key = (time: number, value: number): Keyframe => ({ id: crypto.randomUUID(), time: Math.round(time * fps) / fps, value, easing: 'easeOut' })
  const end = Math.min(l.inPoint + PRESET_SECONDS, l.outPoint - 1 / fps, duration - 1 / fps)
  const next: Layer = {
    ...l, counter: { ...DEFAULT_COUNTER, ...l.counter, enabled: true }, counterValue: to,
    keyframes: { ...l.keyframes, counterValue: [key(l.inPoint, 0), key(end, to)] },
  }
  useStore.setState({ selectedKey: null, layers: layers.map((o) => (o.id === id ? { ...next, ...counterBox(next) } : o)) })
}

export default function CounterPanel({ base, value }: { base: Layer; value: number }) {
  const c = base.counter ?? DEFAULT_COUNTER
  const [open, setOpen] = useState(c.enabled)
  const [draft, setDraft] = useState<string | null>(null) // lets you type "-" or clear the field
  const change = (patch: Partial<Counter>) => apply(base.id, { counter: { ...c, ...patch } })
  const keyed = !!base.keyframes.counterValue?.length
  const whole = (v: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0))
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="rounded border border-[#2a2a2a] px-2 py-1">
      <summary className="cursor-pointer select-none font-semibold">Number Counter / Ticker</summary>
      <div className="space-y-1 pt-1">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={c.enabled} onChange={(e) => change({ enabled: e.target.checked })} /> Enable
        </label>
        {c.enabled && (<>
          <div data-prop="counterValue" className="flex items-center gap-2">
            <button type="button" aria-pressed={keyed} aria-label="Animate Value" title="Animate Value" onClick={() => useStore.getState().toggleStopwatch(base.id, ['counterValue'])}>
              <Timer size={14} className={keyed ? 'text-sky-400' : 'text-neutral-600'} />
            </button>
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 text-neutral-400">Value</span> <PinButton layerId={base.id} type="counterValue" />
              <input type="number" className={input} step={10 ** -c.decimals} value={draft ?? Math.round(value * 1e4) / 1e4} onBlur={() => setDraft(null)}
                onChange={(e) => {
                  setDraft(e.target.value)
                  if (Number.isFinite(e.target.valueAsNumber)) apply(base.id, { counterValue: e.target.valueAsNumber })
                }} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1">
            <label className="text-neutral-400">Prefix<input className={input} maxLength={16} value={c.prefix} placeholder="$" onChange={(e) => change({ prefix: e.target.value })} /></label>
            <label className="text-neutral-400">Suffix<input className={input} maxLength={16} value={c.suffix} placeholder="%" onChange={(e) => change({ suffix: e.target.value })} /></label>
            <label className="text-neutral-400">Decimals<input type="number" className={input} min={0} max={4} value={c.decimals} onChange={(e) => change({ decimals: whole(e.target.value, 4) })} /></label>
            <label className="text-neutral-400">Zero Pad<input type="number" className={input} min={0} max={6} value={c.padZeros} onChange={(e) => change({ padZeros: whole(e.target.value, 6) })} /></label>
          </div>
          <label className="flex items-center gap-2">
            <span className="shrink-0 text-neutral-400">Mode</span>
            <select className={input} value={c.formatMode} onChange={(e) => change({ formatMode: e.target.value as Counter['formatMode'] })}>
              <option value="number">Number</option><option value="timecode">MM:SS Timer</option>
            </select>
          </label>
          <label className="flex items-center gap-2" title="Thousands separators, such as 1,250,000">
            <input type="checkbox" checked={c.useGrouping} disabled={c.formatMode === 'timecode'} onChange={(e) => change({ useGrouping: e.target.checked })} /> Comma Grouping
          </label>
          <label className="flex items-center gap-2" title="Every digit takes the same width, so the number does not jitter">
            <input type="checkbox" checked={c.tabularNums} onChange={(e) => change({ tabularNums: e.target.checked })} /> Tabular Monospace
          </label>
        </>)}
        <button type="button" className="w-full rounded border border-[#2a2a2a] py-0.5 hover:bg-[#2a2a2a]" onClick={() => countUp(base.id)}>Quick Count-Up Preset</button>
      </div>
    </details>
  )
}
