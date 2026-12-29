import { Fragment, useRef, type PointerEvent } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { useStore, type KeyRef, type Layer } from './store'
import { PROPS, type Keyframe } from './animate'
import { togglePlay, usePlayback } from './usePlayback'
import { importAudio } from './media'
import { useAudio } from './useAudio'
import Transitions from './Transitions'

const colors = { rect: '#4f8cff', circle: '#ff8a4c', text: '#a78bfa', image: '#34d399', adjustment: '#94a3b8', path: '#22d3ee', camera: '#f472b6', group: '#fbbf24' }

function timecode(t: number, fps: number) {
  const f = Math.floor(t * fps + 1e-6), s = Math.floor(f / fps)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, f % fps]
    .map((n) => String(n).padStart(2, '0')).join(':')
}

const names = { x: 'Position X', y: 'Position Y', scale: 'Scale', rotation: 'Rotation', opacity: 'Opacity', blur: 'Blur', shadowBlur: 'Shadow blur', gradientAngle: 'Gradient angle',
  trimStart: 'Trim start', trimEnd: 'Trim end', trimOffset: 'Trim offset', speed: 'Playback speed', repCopies: 'Copies', repX: 'Offset X', repY: 'Offset Y', repScale: 'Scale step', repRotate: 'Rotation step', repRadius: 'Radius', repStart: 'Start angle', repFalloff: 'Opacity falloff', brightness: 'Brightness', contrast: 'Contrast', saturation: 'Saturation', hue: 'Hue rotate', rotateX: 'Rotate X', rotateY: 'Rotate Y', z: 'Z depth',
  counterValue: 'Counter value', pathOffset: 'Path offset', pathRadius: 'Circle radius', maskScale: 'Iris size', panX: 'Pan X', panY: 'Pan Y', zoom: 'Zoom', tilt: 'Roll', parallax: 'Parallax' }

function SelectedKey() {
  const ref = useStore((s) => s.selectedKey)
  const key = useStore((s) => ref && s.layers.find((l) => l.id === ref.layerId)?.keyframes[ref.prop]?.find((k) => k.id === ref.id))
  if (!ref || !key) return null
  return (
    <div className="ml-auto flex items-center gap-3 text-neutral-400">
      <span>{names[ref.prop]} keyframe: {key.bezier ? 'custom curve' : key.easing}</span>
      <button className="hover:text-red-400" onClick={() => useStore.getState().removeKey(ref)}>Delete keyframe</button>
    </div>
  )
}

function Diamond({ keyRef, data }: { keyRef: KeyRef; data: Keyframe }) {
  const duration = useStore((s) => s.duration)
  const fps = useStore((s) => s.fps)
  const selected = useStore((s) => s.selectedKey?.id === data.id)
  const drag = useRef<{ x: number; width: number; time: number } | null>(null)
  const end = () => {
    if (drag.current) useStore.getState().dropKey(keyRef)
    drag.current = null
  }
  return (
    <button aria-label={`Keyframe at ${timecode(data.time, fps)}`}
      title={`${timecode(data.time, fps)}, ${data.bezier ? 'custom curve' : data.easing}. Right-click to change easing.`}
      className={`absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize touch-none border ${selected ? 'border-white bg-amber-400' : 'border-neutral-900 bg-neutral-300'}`}
      style={{ left: `${(data.time / duration) * 100}%` }}
      onContextMenu={(e) => { e.preventDefault(); useStore.getState().selectKey(keyRef); useStore.getState().cycleEasing(keyRef) }}
      onPointerDown={(e) => {
        useStore.getState().selectKey(keyRef)
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, width: e.currentTarget.parentElement!.getBoundingClientRect().width, time: data.time }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || Math.abs(e.clientX - d.x) < 3) return
        const t = d.time + ((e.clientX - d.x) / d.width) * duration
        useStore.getState().moveKey(keyRef, Math.min(duration * fps - 1, Math.max(0, Math.round(t * fps))) / fps)
      }}
      onPointerUp={end} onPointerCancel={end} />
  )
}

function Controls() {
  const isPlaying = useStore((s) => s.isPlaying)
  const time = useStore((s) => timecode(s.currentTime, s.fps))
  return (
    <div className="flex items-center gap-3 border-b border-[#2a2a2a] px-3 py-1.5">
      <button aria-label="Jump to start" onClick={() => useStore.getState().setTime(0)}><SkipBack size={15} /></button>
      <button aria-label={isPlaying ? 'Pause' : 'Play'} title="Space" onClick={togglePlay}>
        {isPlaying ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <output className="text-sm tabular-nums text-sky-400">{time}</output>
      <Transitions />
      <SelectedKey />
    </div>
  )
}

function Ruler() {
  const duration = useStore((s) => s.duration)
  const fps = useStore((s) => s.fps)
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const { setTime, setPlaying } = useStore.getState()
    setPlaying(false)
    setTime(Math.round(((e.clientX - r.left) / r.width) * duration * fps) / fps)
  }
  const ticks = (n: number) => `repeating-linear-gradient(to right,#666 0 1px,transparent 1px calc(100% / ${n}))`
  return (
    <div className="relative h-7 cursor-ew-resize touch-none select-none"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e) }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && scrub(e)}>
      {Array.from({ length: duration }, (_, i) => (
        <span key={i} className="absolute top-0.5 pl-1 text-[10px] text-neutral-400" style={{ left: `${(i / duration) * 100}%` }}>{i}s</span>
      ))}
      {duration <= 10 && <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: ticks(duration * fps) }} />}
      <div className="absolute inset-x-0 bottom-0 h-2.5" style={{ background: ticks(duration) }} />
    </div>
  )
}

function Bar({ layer }: { layer: Layer }) {
  const duration = useStore((s) => s.duration)
  const fps = useStore((s) => s.fps)
  const drag = useRef<{ edge: string; x: number; width: number; from: number; to: number } | null>(null)

  const down = (e: PointerEvent<HTMLDivElement>) => {
    useStore.getState().select(layer.id)
    if (layer.locked) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      edge: (e.target as HTMLElement).dataset.edge ?? 'move', x: e.clientX,
      width: e.currentTarget.parentElement!.getBoundingClientRect().width,
      from: layer.inPoint, to: layer.outPoint,
    }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const delta = Math.round(((e.clientX - d.x) / d.width) * duration * fps) / fps
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
    let patch: Partial<Layer>
    if (d.edge === 'in') patch = { inPoint: clamp(d.from + delta, 0, d.to - 1 / fps) }
    else if (d.edge === 'out') patch = { outPoint: clamp(d.to + delta, d.from + 1 / fps, duration) }
    else {
      const shift = clamp(delta, -d.from, duration - d.to)
      patch = { inPoint: d.from + shift, outPoint: d.to + shift }
    }
    useStore.getState().update(layer.id, patch)
  }
  const end = () => { drag.current = null }

  return (
    <div onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      title={`${layer.name}: ${timecode(layer.inPoint, fps)} to ${timecode(layer.outPoint, fps)}`}
      className={`absolute inset-y-1 touch-none rounded-sm ${layer.locked ? 'cursor-not-allowed' : 'cursor-grab'} ${layer.visible ? '' : 'opacity-35'}`}
      style={{ left: `${(layer.inPoint / duration) * 100}%`, width: `${((layer.outPoint - layer.inPoint) / duration) * 100}%`, background: colors[layer.type] }}>
      {!layer.locked && ['in', 'out'].map((edge) => (
        <span key={edge} data-edge={edge} className={`absolute inset-y-0 w-1.5 cursor-ew-resize bg-black/35 ${edge === 'in' ? 'left-0' : 'right-0'}`} />
      ))}
    </div>
  )
}

function Playhead() {
  const ratio = useStore((s) => s.currentTime / s.duration)
  return (
    <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-red-500"
      style={{ left: `calc(240px + (100% - 252px) * ${ratio})` }}>
      <span className="absolute -left-1.5 top-0 border-x-[6px] border-t-[9px] border-x-transparent border-t-red-500" />
    </div>
  )
}

function AudioTrack() {
  const audio = useStore((s) => s.audio)
  if (!audio) return null
  return (
    <div className="grid h-7 shrink-0 grid-cols-[240px_1fr] border-t border-[#2a2a2a] pr-3">
      <div className="flex items-center gap-2 px-3">
        <span className="flex-1 truncate">{audio.name}</span>
        {!audio.url && (
          <label className="cursor-pointer rounded bg-amber-500/20 px-1.5 text-[10px] text-amber-300">
            Relink File
            <input type="file" accept="audio/*" className="sr-only" onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void importAudio(file)
            }} />
          </label>
        )}
        <button aria-label="Remove audio" className="hover:text-red-400" onClick={() => useStore.getState().setAudio(null)}>✕</button>
      </div>
      <svg viewBox="0 0 150 20" preserveAspectRatio="none" className="h-full w-full fill-teal-400/70">
        {audio.peaks.map((p, i) => {
          const h = Math.max(0.5, Math.min(1, p) * 18)
          return <rect key={i} x={i + 0.15} y={10 - h / 2} width={0.7} height={h} />
        })}
      </svg>
    </div>
  )
}

export default function Timeline() {
  useAudio()
  usePlayback()
  const layers = useStore((s) => s.layers)
  const selectedId = useStore((s) => s.selectedId)
  const row = 'grid grid-cols-[240px_1fr] pr-3'
  return (
    <section className="col-span-3 flex min-h-0 flex-col border-t border-[#2a2a2a] bg-[#1e1e1e]">
      <Controls />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="relative min-h-full">
          <div className={`${row} sticky top-0 z-10 border-b border-[#2a2a2a] bg-[#1e1e1e]`}>
            <span className="px-3 py-1.5 text-neutral-400">Layer</span>
            <Ruler />
          </div>
          {[...layers].reverse().map((l) => (
            <Fragment key={l.id}>
            <div className={`${row} h-7 border-b border-[#2a2a2a] ${l.id === selectedId ? 'bg-[#2d3a4d]' : ''}`}>
              <button className="truncate px-3 text-left" onClick={() => useStore.getState().select(l.id)}>{l.name}</button>
              <div className="relative"><Bar layer={l} /></div>
            </div>
              {PROPS.filter((p) => l.keyframes[p]?.length || l.expressions?.[p]?.enabled).map((p) => (
                <div key={p} className={`${row} h-5 border-b border-[#2a2a2a]`}>
                  <span className="pl-8 text-[11px] text-neutral-500">{names[p]} {l.expressions?.[p]?.enabled && <b className="font-serif italic text-sky-400">ƒx</b>}</span>
                  <div className="relative">
                    {(l.keyframes[p] ?? []).filter((k) => k.time <= useStore.getState().duration).map((k) => <Diamond key={k.id} data={k} keyRef={{ layerId: l.id, prop: p, id: k.id }} />)}
                  </div>
                </div>
              ))}
            </Fragment>
          ))}
          {/* drawn last so it sits over the sticky ruler */}
          <div className="pointer-events-none absolute inset-0 z-20"><Playhead /></div>
        </div>
      </div>
      <AudioTrack />
    </section>
  )
}
