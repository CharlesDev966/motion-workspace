import { useEffect, useMemo, useRef, useState } from 'react'
import { keyedValue, type Prop } from './animate'
import { EFFECTS } from './effects'
import { useStore, type Layer } from './store'
import { analyseAudio, BANDS, estimateBpm, pickBeats, type Band, type Flux } from './utils/beatDetector'
import { beatKeys, CURVES, type Style } from './utils/beatKeys'

interface Target { id: string; label: string; factor: number; now: number; min: number; max: number; prop?: Prop; fx?: [string, string] }

function targetsOf(l: Layer, t: number): Target[] {
  const own: [Prop, string, number][] = l.type === 'camera' ? [['zoom', 'Camera Zoom %', 1], ['tilt', 'Roll °', 1], ['panY', 'Pan Y', 1]]
    : l.type === 'adjustment' ? [['opacity', 'Strength %', 100]]
    : [['scale', 'Scale %', 100], ['y', 'Position Y', 1], ['x', 'Position X', 1], ['rotation', 'Rotation °', 1], ['opacity', 'Opacity %', 100]]
  return [
    ...own.map(([prop, label, factor]) => ({ id: prop, prop, label, factor, now: keyedValue(l, prop, t), min: prop === 'opacity' || prop === 'scale' ? 0 : -Infinity, max: prop === 'opacity' ? 1 : Infinity })),
    ...l.effects.flatMap((e) => EFFECTS[e.type].params.map(([name, min, max]) => ({ id: `${e.id}:${name}`, fx: [e.id, name] as [string, string], label: `${EFFECTS[e.type].label}: ${name}`, factor: 1, now: e.params[name], min, max }))),
  ]
}

const field = 'w-full rounded border border-[#2a2a2a] bg-[#121212] px-2 py-1'

export default function BeatSync() {
  const dialog = useRef<HTMLDialogElement>(null)
  const { audio, layers, selectedId, beatMarkers, duration, fps, currentTime } = useStore()
  const [flux, setFlux] = useState<Flux>()
  const [error, setError] = useState('')
  const [band, setBand] = useState<Band>('kick')
  const [sensitivity, setSensitivity] = useState(60)
  const [gap, setGap] = useState(0.25)
  const [prop, setProp] = useState('')
  const [style, setStyle] = useState<Style>('pulse')
  const [base, setBase] = useState<number>()
  const [peak, setPeak] = useState<number>()
  const [ms, setMs] = useState(200)
  const [curve, setCurve] = useState('Ease Out')
  const [inLayer, setInLayer] = useState(false)
  const close = () => useStore.setState({ beatOpen: false })

  useEffect(() => { dialog.current!.showModal() }, [])
  useEffect(() => {
    let live = true
    setFlux(undefined)
    setError('')
    if (audio?.file) analyseAudio(audio.file).then((f) => live && setFlux(f), () => live && setError('That audio could not be analysed.'))
    return () => { live = false }
  }, [audio?.file])
  const found = useMemo(() => flux && pickBeats(flux[band], sensitivity, gap).filter((t) => t < duration), [flux, band, sensitivity, gap, duration])
  useEffect(() => { if (found) useStore.setState({ beatMarkers: found }) }, [found])

  const layer = layers.find((l) => l.id === selectedId)
  const targets = layer ? targetsOf(layer, currentTime) : []
  const target = targets.find((t) => t.id === prop) ?? targets[0]
  const shownBase = base ?? Math.round((target?.now ?? 0) * (target?.factor ?? 1) * 100) / 100
  const shownPeak = peak ?? (style === 'step' ? 15 : Math.round((shownBase ? shownBase * 1.2 : 30) * 100) / 100)
  const bpm = estimateBpm(beatMarkers)

  const generate = () => {
    if (!layer || !target) return
    const clamp = (v: number) => Math.min(target.max, Math.max(target.min, v))
    const options = { style, ms, curve, fps, base: clamp(shownBase / target.factor), start: inLayer ? layer.inPoint : 0, end: Math.min(duration, inLayer ? layer.outPoint : duration),
      peak: style === 'step' ? shownPeak / target.factor : clamp(shownPeak / target.factor) }
    const make = (old: Parameters<typeof beatKeys>[0]) => beatKeys(old, beatMarkers, options).map((k) => ({ ...k, value: clamp(k.value) }))
    const next: Layer = target.prop ? { ...layer, keyframes: { ...layer.keyframes, [target.prop]: make(layer.keyframes[target.prop] ?? []) } }
      : { ...layer, effects: layer.effects.map((e) => e.id !== target.fx![0] ? e : { ...e, keys: { ...e.keys, [target.fx![1]]: make(e.keys[target.fx![1]] ?? []) } }) }
    useStore.setState({ layers: layers.map((l) => (l === layer ? next : l)), selectedKey: null }) // one undo step
    close()
  }

  const number = (label: string, value: number, set: (v: number) => void, step = 1) => (
    <label className="block">{label}
      <input type="number" step={step} value={value} className={field} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set(e.target.valueAsNumber)} />
    </label>
  )
  const select = (label: string, value: string, set: (v: string) => void, options: readonly (readonly [string, string])[]) => (
    <label className="block">{label}
      <select value={value} className={field} onChange={(e) => set(e.target.value)}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>
    </label>
  )

  return (
    <dialog ref={dialog} onClose={close} className="mx-auto mt-10 w-[420px] rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-3 text-neutral-200 backdrop:bg-black/20">
      <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Beat Sync</h2><button aria-label="Close" onClick={close}>✕</button></div>
      <p role="status" className="mb-2 rounded bg-teal-500/10 px-2 py-1 text-teal-300">
        {error || (!audio?.file ? (audio ? 'Relink the audio file to detect beats again.' : 'Add an audio track to detect beats.') : !flux ? 'Analysing audio…' : '')}
        {' '}Detected: {beatMarkers.length} beats{bpm ? ` (~${bpm} BPM)` : ''}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {select('Frequency band', band, (v) => setBand(v as Band), BANDS)}
        {number('Min gap (s)', gap, (v) => setGap(Math.min(1, Math.max(0.15, v))), 0.05)}
        <label className="col-span-2 block">Sensitivity {sensitivity}%
          <input type="range" min={0} max={100} value={sensitivity} className="w-full" onChange={(e) => setSensitivity(Number(e.target.value))} />
        </label>
        {!layer ? <p className="col-span-2 text-amber-300">Select a layer first, then reopen Beat Sync.</p> : (<>
          {select(`Property of ${layer.name}`, target.id, (v) => { setProp(v); setBase(undefined); setPeak(undefined) }, targets.map((t) => [t.id, t.label] as const))}
          {select('Animation style', style, (v) => { setStyle(v as Style); setPeak(undefined) }, [['pulse', 'Pulse & Decay'], ['toggle', 'Step / Toggle'], ['step', 'Cumulative Step']])}
          {number('Base value', shownBase, setBase)}
          {number(style === 'step' ? 'Delta per beat' : 'Peak value', shownPeak, setPeak)}
          {number(style === 'pulse' ? 'Decay (ms)' : 'Transition (ms)', ms, setMs, 10)}
          {select('Curve', curve, setCurve, Object.keys(CURVES).map((c) => [c, c] as const))}
          {select('Range', inLayer ? 'layer' : 'all', (v) => setInLayer(v === 'layer'), [['all', 'Whole Timeline'], ['layer', 'Selected Layer In/Out']])}
        </>)}
      </div>
      <p className="mt-2 text-neutral-500">Replaces this property’s keyframes inside the range.</p>
      <div className="mt-2 flex justify-between">
        <button onClick={() => useStore.setState({ beatMarkers: [] })} className="rounded border border-[#2a2a2a] px-2 py-1 hover:bg-[#2a2a2a]">Clear Beat Markers</button>
        <button onClick={generate} disabled={!layer || layer.locked || !beatMarkers.length} className="rounded bg-sky-600 px-3 py-1 font-semibold disabled:opacity-40">Generate Keyframes</button>
      </div>
    </dialog>
  )
}
