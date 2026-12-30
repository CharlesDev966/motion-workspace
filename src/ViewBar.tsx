import { Frame, Magnet } from 'lucide-react'
import { useView } from './utils/canvasSnapping'

const guides = [['safe', 'Title / Action Safe Margins'], ['thirds', 'Rule of Thirds Grid'], ['cross', 'Center Crosshair']] as const

export default function ViewBar() {
  const view = useView()
  return (
    <div className="mb-1 flex items-center justify-end gap-1">
      <button type="button" aria-label="Smart Snapping" aria-pressed={view.snap} title="Smart Snapping (Hold Alt to bypass)"
        onClick={() => useView.setState({ snap: !view.snap })}
        className={`rounded p-1 hover:bg-[#2a2a2a] ${view.snap ? 'text-[#ff2e93]' : 'text-neutral-500'}`}>
        <Magnet size={15} />
      </button>
      <details className="relative">
        <summary title="Guides & Safe Zones" aria-label="Guides and safe zones"
          className={`cursor-pointer list-none rounded p-1 hover:bg-[#2a2a2a] ${view.safe || view.thirds || view.cross ? 'text-sky-400' : 'text-neutral-500'}`}>
          <Frame size={15} />
        </summary>
        <div className="absolute right-0 top-full z-20 w-56 rounded border border-[#2a2a2a] bg-[#1e1e1e] p-2 shadow-xl">
          {guides.map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 py-0.5">
              <input type="checkbox" checked={view[key]} onChange={() => useView.setState({ [key]: !view[key] })} />{label}
            </label>
          ))}
        </div>
      </details>
    </div>
  )
}
