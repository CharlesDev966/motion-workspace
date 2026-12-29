import { Circle, Square, Type } from 'lucide-react'
import { COMP, useStore, type LayerType } from './store'
import Layers from './Layers'
import Viewport from './Viewport'
import Properties from './Properties'
import Timeline from './Timeline'

const tools: [LayerType, string, typeof Square][] = [
  ['rect', 'Add Rectangle', Square], ['text', 'Add Text', Type], ['circle', 'Add Circle', Circle],
]

export default function App() {
  const add = useStore((s) => s.add)
  const fps = useStore((s) => s.fps)
  const duration = useStore((s) => s.duration)
  return (
    <div className="grid h-full grid-cols-[240px_1fr_260px] grid-rows-[auto_minmax(0,1fr)_30vh]">
      <header className="col-span-3 flex items-center gap-2 border-b border-[#2a2a2a] bg-[#1e1e1e] px-3 py-2">
        {tools.map(([type, label, Icon]) => (
          <button key={type} onClick={() => add(type)}
            className="flex items-center gap-1.5 rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">
            <Icon size={14} /> {label}
          </button>
        ))}
        <p className="ml-auto text-neutral-400">
          Composition: {COMP.width}x{COMP.height}, {fps}fps, {duration}s
        </p>
      </header>
      <Layers />
      <Viewport />
      <Properties />
      <Timeline />
    </div>
  )
}
