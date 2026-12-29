import { useState } from 'react'
import { ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, Timer, Trash2 } from 'lucide-react'
import { EFFECTS, makeEffect, valueOf, type Effect, type EffectType } from './effects'
import { useStore, type Layer } from './store'

const icon = 'p-0.5 text-neutral-400 hover:text-white disabled:opacity-30'

export default function EffectsRack({ layer }: { layer: Layer }) {
  const [menu, setMenu] = useState(false)
  const time = useStore((s) => s.currentTime), fps = useStore((s) => s.fps)
  const list = layer.effects
  const save = (effects: Effect[]) => useStore.getState().update(layer.id, { effects })
  const edit = (id: string, change: Partial<Effect>) => save(list.map((e) => (e.id === id ? { ...e, ...change } : e)))
  const move = (i: number, to: number) => { const next = [...list]; [next[i], next[to]] = [next[to], next[i]]; save(next) }
  const here = Math.round(time * fps) / fps
  // add or replace the keyframe on the current frame
  const keyed = (e: Effect, name: string, value: number) => [...(e.keys[name] ?? []).filter((k) => Math.abs(k.time - here) > 0.5 / fps),
    { id: crypto.randomUUID(), time: here, value, easing: 'linear' as const }].sort((a, b) => a.time - b.time)

  return (
    <div className="space-y-1">
      <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)} className="w-full rounded border border-[#2a2a2a] py-1 hover:bg-[#2a2a2a]">+ Add Effect</button>
      {menu && (
        <div className="rounded border border-[#2a2a2a] bg-[#161616] p-1">
          {[...new Set(Object.values(EFFECTS).map((f) => f.group))].map((group) => (
            <div key={group}>
              <p className="px-1 pt-1 text-neutral-500">{group}</p>
              {(Object.keys(EFFECTS) as EffectType[]).filter((t) => EFFECTS[t].group === group).map((t) => (
                <button key={t} type="button" className="block w-full rounded px-2 py-0.5 text-left hover:bg-[#2a2a2a]"
                  onClick={() => { save([...list, makeEffect(t)]); setMenu(false) }}>{EFFECTS[t].label}</button>
              ))}
            </div>
          ))}
        </div>
      )}
      {list.map((e, i) => (
        <div key={e.id} className="rounded border border-[#2a2a2a]">
          <div className="flex items-center gap-1 px-1 py-0.5">
            <button type="button" className="flex min-w-0 flex-1 items-center gap-1 text-left" aria-expanded={e.open} onClick={() => edit(e.id, { open: !e.open })}>
              {e.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}<span className="truncate">{EFFECTS[e.type].label}</span>
            </button>
            <button type="button" className={icon} aria-label="Toggle effect" aria-pressed={e.on} onClick={() => edit(e.id, { on: !e.on })}>{e.on ? <Eye size={13} /> : <EyeOff size={13} />}</button>
            <button type="button" className={icon} aria-label="Move effect up" disabled={!i} onClick={() => move(i, i - 1)}><ChevronUp size={13} /></button>
            <button type="button" className={icon} aria-label="Move effect down" disabled={i === list.length - 1} onClick={() => move(i, i + 1)}><ChevronDown size={13} /></button>
            <button type="button" className={icon} aria-label="Delete effect" onClick={() => save(list.filter((o) => o.id !== e.id))}><Trash2 size={13} /></button>
          </div>
          {e.open && (
            <div className="space-y-1 border-t border-[#2a2a2a] p-1">
              {EFFECTS[e.type].params.map(([name, min, max]) => {
                const on = !!e.keys[name]?.length, value = valueOf(e, name, time)
                return (
                  <div key={name} className="flex items-center gap-1">
                    <button type="button" aria-label={`Animate ${name}`} aria-pressed={on}
                      onClick={() => edit(e.id, { params: { ...e.params, [name]: value }, keys: { ...e.keys, [name]: on ? [] : keyed(e, name, value) } })}>
                      <Timer size={13} className={on ? 'text-sky-400' : 'text-neutral-600'} />
                    </button>
                    <span className="w-20 shrink-0 text-neutral-400">{name}</span>
                    <input type="range" aria-label={name} className="min-w-0 flex-1 accent-sky-500" min={min} max={max} step={max <= 5 ? 0.05 : 1} value={value}
                      onChange={(ev) => { const v = Number(ev.target.value); edit(e.id, on ? { keys: { ...e.keys, [name]: keyed(e, name, v) } } : { params: { ...e.params, [name]: v } }) }} />
                    <span className="w-8 text-right tabular-nums">{Math.round(value * 100) / 100}</span>
                  </div>
                )
              })}
              {Object.entries(e.colors).map(([name, color]) => (
                <label key={name} className="flex items-center gap-1">
                  <span className="w-24 shrink-0 text-neutral-400">{name}</span>
                  <input type="color" value={color} onChange={(ev) => edit(e.id, { colors: { ...e.colors, [name]: ev.target.value } })} className="h-6 w-full bg-transparent" />
                </label>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
