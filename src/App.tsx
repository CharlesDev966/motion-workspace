import { useCallback, useState } from 'react'
import { Camera, Circle, Download, FolderOpen, Redo2, Save, Spline, Undo2, Video, Wind, Zap, Image, Music, Square, Type } from 'lucide-react'
import { useStore, type LayerType } from './store'
import { redo, undo } from './history'
import { loadProject, saveProject } from './project'
import Composition from './Composition'
import { savePng } from './snapshot'
import Layers from './Layers'
import Viewport from './Viewport'
import Properties from './Properties'
import Timeline from './Timeline'
import ExportModal from './ExportModal'
import Shortcuts from './Shortcuts'
import Templates from './Templates'
import Backdrops from './Backdrops'
import AutoSave from './AutoSave'
import { supportsWebCodecs } from './exportMp4'
import { importAudio, importImage } from './media'

const tools: [LayerType, string, typeof Square][] = [
  ['rect', 'Add Rectangle', Square], ['text', 'Add Text', Type], ['circle', 'Add Circle', Circle],
]

export default function App() {
  const add = useStore((s) => s.add)
  const drawing = useStore((s) => !!s.drawing)
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const previewScale = useStore((s) => s.previewScale)
  const motionBlur = useStore((s) => s.motionBlur)
  const draft = useStore((s) => s.draft)
  const [exporting, setExporting] = useState(false)
  const [help, setHelp] = useState(false)
  const [picking, setPicking] = useState(false)
  const closeExport = useCallback(() => setExporting(false), [])
  const startExport = () => {
    useStore.getState().setPlaying(false)
    if (supportsWebCodecs()) setExporting(true)
    else alert('MP4 export needs WebCodecs, which this browser does not support. Try the latest Chrome or Edge, on localhost or HTTPS.')
  }
  return (
    <div className="grid h-full grid-cols-[240px_1fr_260px] grid-rows-[auto_minmax(0,1fr)_30vh]">
      <header className="col-span-3 flex flex-wrap items-center gap-2 border-b border-[#2a2a2a] bg-[#1e1e1e] px-3 py-2">
        <div className="mr-2 flex items-center gap-2 border-r border-[#2a2a2a] pr-3">
          <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-sky-500/30 bg-sky-500/10 py-1 pl-1 pr-3 font-semibold text-sky-300">
            <span aria-hidden className="grid size-5 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-violet-500 text-[11px] font-bold text-white">C</span>
            Cloudie Motion
          </span>
          <a href="/" className="whitespace-nowrap rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">← Design Studio</a>
        </div>
        {tools.map(([type, label, Icon]) => (
          <button key={type} onClick={() => add(type)}
            className="flex items-center gap-1.5 rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">
            <Icon size={14} /> {label}
          </button>
        ))}
        <button onClick={() => add('adjustment')} className="rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">
          Add Adjustment Layer
        </button>
        <button onClick={() => useStore.getState().togglePathTool()} aria-pressed={drawing}
          className="flex items-center gap-1.5 rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a] aria-pressed:border-sky-500 aria-pressed:text-sky-400">
          <Spline size={14} /> Pen Tool
        </button>
        <button onClick={() => add('camera')} className="flex items-center gap-1.5 rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">
          <Video size={14} /> Add Camera
        </button>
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
        {([['Undo (Ctrl+Z)', Undo2, undo, !canUndo], ['Redo (Ctrl+Y)', Redo2, redo, !canRedo], ['Save Project', Save, saveProject, false]] as const).map(([label, Icon, run, off]) => (
          <button key={label} aria-label={label} title={label} onClick={run} disabled={off}
            className="rounded border border-[#2a2a2a] p-2 hover:bg-[#2a2a2a] disabled:opacity-35">
            <Icon size={14} />
          </button>
        ))}
        <label title="Load Project" className="cursor-pointer rounded border border-[#2a2a2a] p-2 hover:bg-[#2a2a2a] focus-within:border-sky-500">
          <FolderOpen size={14} />
          <input type="file" accept=".json,application/json" aria-label="Load Project" className="sr-only" onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void loadProject(file)
          }} />
        </label>
        <button onClick={() => setPicking(true)} className="rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">
          Templates
        </button>
        <Backdrops />
        <Composition />
        <button onClick={() => useStore.getState().togglePreview()} title="Preview quality. Export is always full resolution."
          className="rounded border border-[#2a2a2a] px-2 py-1 hover:bg-[#2a2a2a]">
          Preview: {previewScale === 1 ? 'Full' : 'Half'}
        </button>
        <button onClick={() => useStore.getState().toggleDraft()} aria-pressed={draft}
          title="Fast draft: hides blur and shadows in the preview. Export and PNG keep them."
          className={`flex items-center gap-1.5 rounded border px-2 py-1 hover:bg-[#2a2a2a] ${draft ? 'border-amber-400 text-amber-300' : 'border-[#2a2a2a] text-neutral-500'}`}>
          <Zap size={14} /> Draft
        </button>
        <button onClick={() => useStore.getState().toggleMotionBlur()} aria-pressed={motionBlur}
          title="Motion blur for layers that have it switched on. Hidden in Half preview, kept in export."
          className={`flex items-center gap-1.5 rounded border px-2 py-1 hover:bg-[#2a2a2a] ${motionBlur ? 'border-sky-500 text-sky-400' : 'border-[#2a2a2a] text-neutral-500'}`}>
          <Wind size={14} /> Motion Blur
        </button>
        <button onClick={startExport} className="flex items-center gap-1.5 rounded bg-sky-600 px-3 py-1.5 font-medium text-white hover:bg-sky-500">
          <Download size={14} /> Export MP4
        </button>
        <button aria-label="Save current frame as PNG" title="Save current frame as PNG" onClick={savePng}
          className="rounded border border-[#2a2a2a] p-2 hover:bg-[#2a2a2a]">
          <Camera size={14} />
        </button>
        <button aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => setHelp(true)}
          className="size-8 rounded border border-[#2a2a2a] font-semibold hover:bg-[#2a2a2a]">
          ?
        </button>
      </header>
      <Layers />
      <Viewport />
      <Properties />
      <Timeline />
      {help && <Shortcuts onClose={() => setHelp(false)} />}
      <AutoSave />
      {picking && <Templates onClose={() => setPicking(false)} />}
      {exporting && <ExportModal onClose={closeExport} />}
    </div>
  )
}
