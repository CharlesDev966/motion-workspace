import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { curves, type Bezier } from './animate'
import { useStore } from './store'

const presets: [string, Bezier][] = [
  ['Linear', [0, 0, 1, 1]], ['Ease', [0.25, 0.1, 0.25, 1]], ['Ease In', [0.42, 0, 1, 1]],
  ['Ease Out', [0, 0, 0.58, 1]], ['Overshoot', [0.34, 1.56, 0.64, 1]],
]
// curve space to the 120x120 box; y has headroom from -0.4 to 1.6 for overshoot
const px = (x: number) => 10 + x * 100
const py = (y: number) => 96 - y * 60
const clamp = (v: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, v)) * 100) / 100

export default function CurveEditor() {
  const ref = useStore((s) => (s.selectedKey?.layerId === s.selectedId ? s.selectedKey : null))
  const layer = useStore((s) => s.layers.find((l) => l.id === ref?.layerId))
  const svg = useRef<SVGSVGElement>(null)
  const dragging = useRef<0 | 2 | null>(null)
  const keys = ref && layer?.keyframes[ref.prop]
  const key = keys?.find((k) => k.id === ref!.id)
  if (!ref || !layer || !keys || !key) return null
  const curve = key.bezier ?? curves[key.easing]
  const [x1, y1, x2, y2] = curve

  /** i is the index of the handle's x value: 0 or 2 */
  const setHandle = (i: 0 | 2, x: number, y: number) => {
    const next: Bezier = [...curve]
    next[i] = clamp(x, 0, 1)
    next[i + 1] = clamp(y, -0.4, 1.6)
    useStore.getState().setCurve(ref, next)
  }
  const drag = (e: PointerEvent) => {
    if (dragging.current === null) return
    const r = svg.current!.getBoundingClientRect()
    setHandle(dragging.current, (((e.clientX - r.left) / r.width) * 120 - 10) / 100, (96 - ((e.clientY - r.top) / r.height) * 120) / 60)
  }
  const nudge = (i: 0 | 2) => (e: KeyboardEvent) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
    if (!move) return
    e.preventDefault()
    e.stopPropagation()
    setHandle(i, curve[i] + move[0] * 0.05, curve[i + 1] + move[1] * 0.05)
  }

  return (
    <div className="space-y-2 border-b border-[#2a2a2a] p-3">
      <h3 className="font-semibold">Keyframe curve</h3>
      {keys[keys.length - 1].id === key.id && <p className="text-neutral-500">This is the last keyframe. The curve applies once another follows it.</p>}
      <div className="flex gap-2">
        <svg ref={svg} viewBox="0 0 120 120" width={120} height={120} className="shrink-0 touch-none rounded border border-[#2a2a2a] bg-[#121212]"
          onPointerMove={drag} onPointerUp={() => { dragging.current = null }} onPointerCancel={() => { dragging.current = null }}>
          <path d={`M10 ${py(0)}H110M10 ${py(1)}H110`} stroke="#333" strokeDasharray="3 3" />
          <path d={`M10 ${py(0)}L${px(x1)} ${py(y1)}M110 ${py(1)}L${px(x2)} ${py(y2)}`} stroke="#777" />
          <path d={`M10 ${py(0)}C${px(x1)} ${py(y1)} ${px(x2)} ${py(y2)} 110 ${py(1)}`} fill="none" stroke="#38bdf8" strokeWidth={2} />
          {([0, 2] as const).map((i) => (
            <circle key={i} cx={px(curve[i])} cy={py(curve[i + 1])} r={6} fill="#fbbf24" className="cursor-grab focus:stroke-white"
              tabIndex={0} role="button" aria-label={`Curve handle ${i / 2 + 1}. Move with arrow keys.`} onKeyDown={nudge(i)}
              onPointerDown={(e) => {
                if (layer.locked || e.button !== 0) return
                dragging.current = i
                svg.current!.setPointerCapture(e.pointerId)
              }} />
          ))}
        </svg>
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          {presets.map(([name, value]) => (
            <button key={name} disabled={layer.locked} aria-pressed={value.every((v, i) => v === curve[i])}
              onClick={() => useStore.getState().setCurve(ref, [...value])}
              className="rounded border border-[#2a2a2a] px-1 text-left hover:bg-[#2a2a2a] aria-pressed:border-sky-500 disabled:opacity-40">
              {name}
            </button>
          ))}
        </div>
      </div>
      <p className="tabular-nums text-neutral-500">{curve.join(', ')}</p>
    </div>
  )
}
