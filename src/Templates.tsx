import { useEffect, useRef } from 'react'
import { loadTemplate, templates } from './templates'

export default function Templates({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()} aria-label="Templates"
      className="m-auto w-96 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-0 text-neutral-300 backdrop:bg-black/70">
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Start from a template</h2>
          <button onClick={onClose} aria-label="Close" className="px-1 hover:text-white">✕</button>
        </div>
        {templates.map((t) => (
          <button key={t.name} onClick={() => loadTemplate(t) && onClose()}
            className="block w-full rounded border border-[#2a2a2a] p-3 text-left hover:border-sky-500 hover:bg-[#262626]">
            <span className="block font-semibold">{t.name}</span>
            <span className="text-neutral-500">{t.about}</span>
          </button>
        ))}
      </div>
    </dialog>
  )
}
