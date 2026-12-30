import { useSyncExternalStore } from 'react'
import type { Bezier } from '../animate'
import { useStore, type KeyRef } from '../store'
import { newStep } from '../history'

const STORE = 'cloudie_motion_custom_curves'
type Preset = [name: string, curve: Bezier]
const builtIn: Preset[] = [
  ['Linear', [0, 0, 1, 1]], ['Ease', [0.25, 0.1, 0.25, 1]], ['Ease In', [0.42, 0, 1, 1]], ['Ease Out', [0, 0, 0.58, 1]],
  ['Overshoot', [0.34, 1.56, 0.64, 1]], ['Expo Out', [0.16, 1, 0.3, 1]], ['Back InOut', [0.68, -0.6, 0.32, 1.6]], ['Quint Snap', [0.83, 0, 0.17, 1]],
]

function read(): Preset[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    return list.filter((p: Preset) => typeof p?.[0] === 'string' && p[1]?.length === 4 && p[1].every(Number.isFinite))
  } catch { return [] }
}
let custom = read()
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
function write(next: Preset[]) {
  try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { return alert('Could not save the preset: browser storage is full or blocked.') }
  custom = next
  listeners.forEach((fn) => fn())
}

export default function CurvePresets({ refs, curve, className = '' }: { refs: KeyRef[]; curve?: Bezier; className?: string }) {
  const saved = useSyncExternalStore(subscribe, () => custom)
  const chip = 'flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#2a2a2a] px-1.5 text-[11px] leading-5 hover:bg-[#2a2a2a] aria-pressed:border-sky-500 disabled:opacity-40'
  const item = ([name, value]: Preset) => (
    <button key={name} className={chip} disabled={!refs.length} aria-pressed={!!curve && value.every((v, i) => v === curve[i])}
      onClick={() => { newStep(); useStore.getState().setCurves(refs, [...value]) }}>
      <svg viewBox="-1 -9 18 34" width={14} height={16} aria-hidden>
        <path d={`M0 16C${value[0] * 16} ${16 - value[1] * 16} ${value[2] * 16} ${16 - value[3] * 16} 16 0`} fill="none" stroke="#38bdf8" strokeWidth={2} />
      </svg>
      {name}
    </button>
  )
  return (
    <div role="group" aria-label="Curve presets" className={`flex gap-1 ${className}`}>
      <button className={chip} disabled={!curve} onClick={() => {
        const name = prompt('Preset name')?.trim().slice(0, 24)
        if (!name || !curve) return
        if (builtIn.some(([n]) => n === name)) return alert('That name belongs to a built-in preset. Choose another.')
        write([...custom.filter(([n]) => n !== name), [name, [...curve]]])
      }}>+ Save Current Curve</button>
      {saved.map((p) => (
        <span key={p[0]} className="flex shrink-0">
          {item(p)}
          <button aria-label={`Delete preset ${p[0]}`} className="px-0.5 text-neutral-500 hover:text-red-400" onClick={() => write(custom.filter(([n]) => n !== p[0]))}>×</button>
        </span>
      ))}
      {builtIn.map(item)}
    </div>
  )
}
