import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter, Crosshair } from 'lucide-react'
import { useStore } from './store'
import { align, selection, type Action } from './utils/align'

const rows: [Action, string, typeof Crosshair][][] = [
  [['left', 'Align Left', AlignStartVertical], ['hcenter', 'Align Horizontal Center', AlignCenterVertical], ['right', 'Align Right', AlignEndVertical],
    ['top', 'Align Top', AlignStartHorizontal], ['vcenter', 'Align Vertical Middle', AlignCenterHorizontal], ['bottom', 'Align Bottom', AlignEndHorizontal]],
  [['hdist', 'Distribute Horizontally', AlignHorizontalDistributeCenter], ['vdist', 'Distribute Vertically', AlignVerticalDistributeCenter], ['center', 'Center in Composition', Crosshair]],
]

export default function AlignBar() {
  const count = useStore((s) => selection(s.layers, s.selectedId, new Set(s.selectedLayerIds)).length)
  return (
    <div role="toolbar" aria-label="Align and distribute" className="space-y-1">
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-6 gap-1">
          {row.map(([action, label, Icon]) => {
            const spread = action.endsWith('dist')
            return (
              <button key={action} type="button" aria-label={label} disabled={!count || (spread && count < 3)}
                title={spread && count < 3 ? `${label} (select 3 or more layers)` : label} onClick={() => align(action)}
                className="grid h-7 place-items-center rounded border border-[#2a2a2a] hover:bg-[#2a2a2a] disabled:opacity-30">
                <Icon size={14} />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
