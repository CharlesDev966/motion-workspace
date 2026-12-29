import type { ReactNode } from 'react'
import { Range } from './GradientEditor'
import { useStore, type Layer } from './store'

const input = 'w-full rounded border border-[#2a2a2a] bg-[#121212] px-2 py-0.5'
type Row = (prop: 'repCopies' | 'repX' | 'repY' | 'repScale' | 'repRotate' | 'repRadius' | 'repStart' | 'repFalloff', label: string, min: number, max: number, unit: string) => ReactNode

export default function MotionControls({ layer, set, row }: { layer: Layer; set: (patch: Partial<Layer>) => void; row: Row }) {
  const hasBeat = useStore((s) => !!s.audio?.envelope)
  const camera = layer.type === 'camera'
  return (
    <>
      {['rect', 'circle', 'path', 'text', 'image', 'group'].includes(layer.type) && (
        <>
          <label className="flex items-center gap-2 pt-1 font-semibold">
            <input type="checkbox" checked={layer.repeat} onChange={(e) => set({ repeat: e.target.checked })} /> Repeater
          </label>
          {layer.repeat && (
            <>
              <select aria-label="Repeater mode" className={input} value={layer.repMode} onChange={(e) => set({ repMode: e.target.value as Layer['repMode'] })}>
                <option value="linear">Linear</option><option value="radial">Radial</option>
              </select>
              {row('repCopies', 'Copies', 1, 24, '')}
              {layer.repMode === 'linear'
                ? <>{row('repX', 'Offset X', -500, 500, '')}{row('repY', 'Offset Y', -500, 500, '')}{row('repScale', 'Scale Step', -30, 30, '%')}{row('repRotate', 'Rot Step', -180, 180, '°')}</>
                : <>{row('repRadius', 'Radius', 0, 900, '')}{row('repStart', 'Start Angle', 0, 360, '°')}</>}
              {row('repFalloff', 'Fade', 0, 100, '%')}
            </>
          )}
        </>
      )}
      {hasBeat && layer.type !== 'adjustment' && (
        <>
          <label className="flex items-center gap-2 pt-1 font-semibold">
            <input type="checkbox" checked={layer.react} onChange={(e) => set({ react: e.target.checked })} /> Audio React
          </label>
          {layer.react && (
            <>
              <select aria-label="Target Property" className={input} disabled={camera} value={camera ? 'zoom' : layer.reactTarget} onChange={(e) => set({ reactTarget: e.target.value as Layer['reactTarget'] })}>
                {camera ? <option value="zoom">Camera Zoom %</option> : <><option value="scale">Scale %</option><option value="glow">Glow Intensity</option><option value="bounce">Y Bounce</option></>}
              </select>
              <Range label="Sensitivity %" value={layer.reactAmount} min={0} max={200} onChange={(reactAmount) => set({ reactAmount })} />
            </>
          )}
        </>
      )}
    </>
  )
}
