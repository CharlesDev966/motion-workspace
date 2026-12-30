import { useEffect, useRef } from 'react'

const rows = [
  ['Space', 'Play or pause'], ['Enter / Esc', 'Finish or cancel a path'], ['← / →', 'Step 1 frame'], ['Shift + ← / →', 'Step 10 frames'],
  ['Home or 0', 'Jump to the start'], ['P, S, R, T', 'Show Position, Scale, Rotation, Opacity'],
  ['Delete or Backspace', 'Delete the selected keyframe, otherwise the layer'],
  ['Ctrl/Cmd + D', 'Duplicate selection'], ['Ctrl/Cmd + click, Shift + click', 'Toggle or range-select layers'], ['Ctrl/Cmd + A', 'Select all unlocked layers'], ['Ctrl/Cmd + Z', 'Undo'], ['Ctrl + Y or Cmd + Shift + Z', 'Redo'],
]

export default function Shortcuts({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()} aria-label="Keyboard shortcuts"
      className="m-auto w-96 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-0 text-neutral-300 backdrop:bg-black/70">
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Keyboard shortcuts</h2>
          <button onClick={onClose} aria-label="Close" className="px-1 hover:text-white">✕</button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          {rows.map(([key, action]) => (
            <div key={key} className="contents">
              <dt><kbd className="rounded border border-[#3a3a3a] bg-[#121212] px-1.5 py-0.5">{key}</kbd></dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  )
}
