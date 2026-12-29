import { create } from 'zustand'
import type { Prop } from './animate'
import { useStore } from './store'
import { canExpress, compile, defaults, PRESETS, type Params, type Preset, type PropertyExpression } from './utils/expressionEngine'

const useDrawer = create<{ target: { id: string; prop: Prop; top: number } | null }>(() => ({ target: null }))
const field = 'w-full rounded border border-[#2a2a2a] bg-[#121212] px-2 py-0.5'

function write(id: string, prop: Prop, x: PropertyExpression | null) {
  useStore.setState((s) => ({
    layers: s.layers.map((l) => {
      if (l.id !== id || l.locked) return l
      const expressions = { ...l.expressions }
      if (x) expressions[prop] = x
      else delete expressions[prop]
      return { ...l, expressions }
    }),
  }))
}

export function FxButton({ id, prop, label }: { id: string; prop: Prop; label?: string }) {
  const on = useStore((s) => !!s.layers.find((l) => l.id === id)?.expressions?.[prop]?.enabled)
  if (!canExpress(prop)) return null
  return (
    <button type="button" aria-label={`Expression for ${prop}`} aria-pressed={on} title={`Expression (${prop})`}
      className={`rounded px-0.5 font-serif italic ${on ? 'bg-sky-600 text-white' : 'text-neutral-600 hover:text-neutral-300'}`}
      onClick={(e) => {
        const top = Math.min(e.currentTarget.getBoundingClientRect().top, innerHeight - 280)
        useDrawer.setState((s) => ({ target: s.target?.id === id && s.target.prop === prop ? null : { id, prop, top } }))
      }}>
      ƒx{label}
    </button>
  )
}

const SLIDERS: Partial<Record<Preset, [keyof Params, string, number, number, number][]>> = {
  inertialBounce: [['amp', 'Amplitude ×', 0, 3, 0.1], ['freq', 'Frequency', 0.5, 8, 0.1], ['decay', 'Decay', 0.5, 15, 0.5]],
  floatWave: [['amp', 'Amplitude', 0, 300, 1], ['freq', 'Frequency', 0.05, 4, 0.05], ['offset', 'Phase', 0, 6.28, 0.01]],
  pendulum: [['amp', 'Amplitude', 0, 300, 1], ['freq', 'Frequency', 0.05, 4, 0.05]],
  spinContinuous: [['speed', 'Speed /s', -720, 720, 5]],
}

export function ExpressionDrawer() {
  const target = useDrawer((s) => s.target)
  const layer = useStore((s) => s.layers.find((l) => l.id === target?.id))
  const selected = useStore((s) => s.selectedId)
  if (!target || !layer || layer.id !== selected) return null
  const { id, prop, top } = target
  const x = layer.expressions?.[prop]
  const keys = layer.keyframes[prop]?.length ?? 0
  const needsKeys = x && (x.preset.startsWith('loop') || x.preset === 'inertialBounce') && keys < 2
  const change = (patch: Partial<PropertyExpression>) => x && write(id, prop, { ...x, ...patch })
  return (
    <div role="dialog" aria-label={`Expression for ${prop}`} style={{ top }}
      onKeyDown={(e) => e.key === 'Escape' && useDrawer.setState({ target: null })}
      className="fixed right-[268px] z-40 w-60 space-y-2 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-2 shadow-xl">
      <div className="flex justify-between font-semibold">
        <span>ƒx {prop}</span>
        <button aria-label="Close" onClick={() => useDrawer.setState({ target: null })}>✕</button>
      </div>
      <fieldset disabled={layer.locked} className="space-y-2 disabled:opacity-50">
        <select aria-label="Expression preset" className={field} value={x?.preset ?? ''}
          onChange={(e) => {
            const preset = e.target.value as Preset
            write(id, prop, { enabled: true, preset, params: defaults(preset), customFormula: x?.customFormula ?? 'v + sin(t * PI) * 20' })
          }}>
          <option value="" disabled>Choose a preset…</option>
          {PRESETS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
        {x && SLIDERS[x.preset]?.map(([key, name, min, max, step]) => (
          <label key={key} className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-neutral-400">{name}</span>
            <input type="range" aria-label={name} className="min-w-0 flex-1 accent-sky-500" min={min} max={max} step={step}
              value={x.params[key] ?? defaults(x.preset)[key] ?? 0} onChange={(e) => change({ params: { ...x.params, [key]: Number(e.target.value) } })} />
            <span className="w-8 text-right tabular-nums">{x.params[key]}</span>
          </label>
        ))}
        {x?.preset === 'customMath' && (
          <div className="space-y-1">
            <input aria-label="Formula" className={`${field} font-mono`} maxLength={200} spellCheck={false}
              value={x.customFormula ?? ''} onChange={(e) => change({ customFormula: e.target.value })} />
            <span className={compile(x.customFormula || 'v') ? 'text-emerald-400' : 'text-red-400'}>
              {compile(x.customFormula || 'v') ? 'Valid' : 'Syntax Error'}
            </span>
            <p className="text-[10px] text-neutral-500">t v dur index PI · sin cos abs min max clamp floor round</p>
          </div>
        )}
        {needsKeys && <p className="text-amber-300">Add at least 2 keyframes for this preset.</p>}
        {x && (
          <div className="flex justify-between">
            <label className="flex items-center gap-1"><input type="checkbox" checked={x.enabled} onChange={(e) => change({ enabled: e.target.checked })} /> Enabled</label>
            <button className="hover:text-red-400" onClick={() => write(id, prop, null)}>Remove</button>
          </div>
        )}
      </fieldset>
    </div>
  )
}
