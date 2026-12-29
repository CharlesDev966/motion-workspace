import { useCallback, useState } from 'react'
import { Circle, Download, Image, Music, Square, Type } from 'lucide-react'
import { COMP, useStore, type LayerType } from './store'
import Layers from './Layers'
import Viewport from './Viewport'
import Properties from './Properties'
import Timeline from './Timeline'
import ExportModal from './ExportModal'
import { supportsWebCodecs } from './exportMp4'
import { importAudio, importImage } from './media'

const tools: [LayerType, string, typeof Square][] = [
  ['rect', 'Add Rectangle', Square], ['text', 'Add Text', Type], ['circle', 'Add Circle', Circle],
]

export default function App() {
  const add = useStore((s) => s.add)
  const previewScale = useStore((s) => s.previewScale)
  const [exporting, setExporting] = useState(false)
  const closeExport = useCallback(() => setExporting(false), [])
  const startExport = () => {
    useStore.getState().setPlaying(false)
    if (supportsWebCodecs()) setExporting(true)
    else alert('MP4 export needs WebCodecs, which this browser does not support. Try the latest Chrome or Edge, on localhost or HTTPS.')
  }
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
        {([['Add Image', 'image/*', Image, importImage], ['Add Audio', 'audio/*', Music, importAudio]] as const).map(([label, accept, Icon, load]) => (
          <label key={label} className="flex cursor-pointer items-center gap-1.5 rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a] focus-within:border-sky-500">
            <Icon size={14} /> {label}
            <input type="file" accept={accept} className="sr-only" onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = '' // allows picking the same file again
              if (file) void load(file)
            }} />
          </label>
        ))}
        <p className="ml-auto text-neutral-400">
          Composition: {COMP.width}x{COMP.height}, {fps}fps, {duration}s
        </p>
        <button onClick={() => useStore.getState().togglePreview()} title="Preview quality. Export is always 1920x1080."
          className="rounded border border-[#2a2a2a] px-2 py-1 hover:bg-[#2a2a2a]">
          Preview: {previewScale === 1 ? 'Full' : 'Half'}
        </button>
        <button onClick={startExport} className="flex items-center gap-1.5 rounded bg-sky-600 px-3 py-1.5 font-medium text-white hover:bg-sky-500">
          <Download size={14} /> Export MP4
        </button>
      </header>
      <Layers />
      <Viewport />
      <Properties />
      <Timeline />
      {exporting && <ExportModal onClose={closeExport} />}
    </div>
  )
}
