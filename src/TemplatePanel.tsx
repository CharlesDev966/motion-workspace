import { useState } from 'react'
import { ChevronDown, ChevronUp, Pin, Trash2 } from 'lucide-react'
import { replaceImage } from './media'
import { useStore } from './store'
import { controlKey, detectInputs, fieldOf, findLayer, newControl, SLIDERS, valueKey, type PropType, type TemplateControl } from './template'
import type { Layer } from './store'

const field = 'w-full min-w-0 rounded border border-[#2a2a2a] bg-[#121212] px-2 py-1'
const button = 'rounded border border-[#2a2a2a] px-2 py-1 hover:bg-[#2a2a2a]'

export function PinButton({ layerId, type, prop }: { layerId: string; type: PropType; prop?: string }) {
  const key = controlKey({ layerId, propType: type, propKey: prop })
  const pinned = useStore((s) => s.templateControls.find((c) => controlKey(c) === key)?.id)
  return (
    <button type="button" aria-pressed={!!pinned} aria-label={`Expose ${prop ?? type} to Template`} title="Pin / Expose to Template"
      className={`shrink-0 ${pinned ? 'text-sky-400' : 'text-neutral-600 hover:text-neutral-300'}`}
      onClick={(e) => {
        e.preventDefault() // inside a <label>, a click must not reach the field
        const s = useStore.getState(), layer = findLayer(s.layers, layerId)
        if (pinned) s.removeTemplateControl(pinned)
        else if (layer) s.addTemplateControl(newControl(layer, type, prop))
      }}>
      <Pin size={13} />
    </button>
  )
}

/** Keeps what is being typed until it is a usable value. */
function Draft({ value, apply, ...props }: { value: string; apply: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  const [draft, setDraft] = useState<string | null>(null)
  return <input {...props} className={field} value={draft ?? value} onBlur={() => setDraft(null)}
    onChange={(e) => { setDraft(e.target.value); apply(e.target.value) }} />
}

function Value({ control, layer }: { control: TemplateControl; layer: Layer }) {
  const time = useStore((s) => s.currentTime)
  const apply = (v: unknown) => useStore.getState().applyTemplateControlValue(control.id, v)
  const unit = SLIDERS[control.propKey ?? '']?.[4] ?? 1
  const stored = valueKey(layer, control, time)?.value ?? layer[fieldOf(control)]
  const label = control.label
  if (control.propType === 'imageSrc') return (
    <label className={`${button} block cursor-pointer text-center focus-within:border-sky-500`}>
      {layer.img ? 'Replace Image / Logo' : 'Relink Image / Logo'}
      <input type="file" accept="image/*" aria-label={label} className="sr-only" onChange={(e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) void replaceImage(control.id, file)
      }} />
    </label>
  )
  if (control.propType === 'text') return (
    <textarea aria-label={label} rows={1} className={`${field} [field-sizing:content] max-h-32 resize-none`} value={layer.text}
      disabled={!!layer.counter?.enabled} onChange={(e) => apply(e.target.value)} />
  )
  if (control.propType === 'fillColor' || control.propType === 'strokeColor') return (
    <>
      <div className="flex gap-2">
        <input type="color" aria-label={label} className="h-7 w-12 bg-transparent" value={String(stored)} onChange={(e) => apply(e.target.value)} />
        <Draft aria-label={`${label} hex`} maxLength={7} value={String(stored)} apply={(v) => /^#[0-9a-f]{6}$/i.test(v) && apply(v.toLowerCase())} />
      </div>
      {control.propType === 'fillColor' && layer.fillType !== 'solid' && <p className="text-amber-300">This layer uses a {layer.fillType} fill, so this colour may not show.</p>}
    </>
  )
  const shown = Math.round(((stored as number) / unit) * 1000) / 1000
  const number = (v: string) => v.trim() !== '' && apply(Number(v))
  if (control.propType === 'counterValue') return (
    <div className="flex gap-1">
      <button aria-label={`Decrease ${label}`} className={button} onClick={() => apply(shown - 1)}>−</button>
      <Draft type="number" aria-label={label} value={String(shown)} apply={number} />
      <button aria-label={`Increase ${label}`} className={button} onClick={() => apply(shown + 1)}>+</button>
    </div>
  )
  return (
    <div className="flex items-center gap-2">
      <input type="range" aria-label={label} className="min-w-0 flex-1 accent-sky-500" min={control.min} max={control.max} step={control.step}
        value={shown} onChange={(e) => number(e.target.value)} />
      <span className="w-10 text-right tabular-nums">{Math.round(shown)}</span>
    </div>
  )
}

export default function TemplatePanel() {
  const controls = useStore((s) => s.templateControls)
  const layers = useStore((s) => s.layers)
  const [editing, setEditing] = useState(false)
  const autoDetect = () => {
    const have = new Set(controls.map(controlKey))
    const found = detectInputs(layers).filter((c) => !have.has(controlKey(c)))
    if (!found.length) return alert('No new text, counters or accent colours to pin.')
    if (confirm(`Pin ${found.length} control${found.length > 1 ? 's' : ''}?\n\n${found.map((c) => c.label).join('\n')}`))
      useStore.getState().addTemplateControl(...found)
  }
  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto border-l border-[#2a2a2a] bg-[#1e1e1e] p-3">
      <div className="flex gap-2">
        <button className={button} onClick={autoDetect}>Auto-Detect Key Inputs</button>
        {!!controls.length && <button className={`${button} ml-auto`} aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Customize Controls'}</button>}
      </div>
      {!controls.length && <p className="text-neutral-500">No controls yet. Use the pin icons in Properties, or Auto-Detect.</p>}
      {controls.map((c, i) => {
        const layer = findLayer(layers, c.layerId)
        const { updateTemplateControl: change, reorderTemplateControl: move, removeTemplateControl: remove, select } = useStore.getState()
        return (
          <div key={c.id} className="space-y-1 border-b border-[#2a2a2a] pb-2">
            <div className="flex items-center gap-1">
              {editing
                ? <input aria-label="Control label" className={field} maxLength={80} value={c.label} onChange={(e) => change(c.id, { label: e.target.value })} />
                : <span className="min-w-0 flex-1 truncate font-semibold" title={c.label}>{c.label}</span>}
              {layer
                ? <button title="Select this layer" className="max-w-20 shrink-0 truncate rounded bg-[#2a2a2a] px-1 text-[10px] text-neutral-400"
                    onClick={() => { if (layers.includes(layer)) select(layer.id) }}>{layer.name}</button>
                : <span className="shrink-0 rounded bg-amber-500/20 px-1 text-[10px] text-amber-300">Missing Layer</span>}
              {editing && (
                <>
                  <button aria-label="Move up" disabled={i === 0} className="disabled:opacity-30" onClick={() => move(c.id, -1)}><ChevronUp size={14} /></button>
                  <button aria-label="Move down" disabled={i === controls.length - 1} className="disabled:opacity-30" onClick={() => move(c.id, 1)}><ChevronDown size={14} /></button>
                  <button aria-label="Unpin control" className="hover:text-red-400" onClick={() => remove(c.id)}><Trash2 size={14} /></button>
                </>
              )}
            </div>
            {editing && c.propType === 'numberSlider' && (
              <div className="flex gap-1">
                {(['min', 'max', 'step'] as const).map((k) => (
                  <label key={k} className="flex min-w-0 items-center gap-1 text-neutral-400">{k}
                    <Draft type="number" value={String(c[k] ?? '')} apply={(v) => v !== '' && (k !== 'step' || Number(v) > 0) && change(c.id, { [k]: Number(v) })} />
                  </label>
                ))}
              </div>
            )}
            {!editing && layer && (
              <fieldset disabled={layer.locked && !layer.backdrop} className="space-y-1 disabled:opacity-50"><Value control={c} layer={layer} /></fieldset>
            )}
          </div>
        )
      })}
    </div>
  )
}
