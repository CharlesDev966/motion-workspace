import { useEffect, useRef, useState } from 'react'
import { exportMp4 } from './exportMp4'
import { useStore } from './store'

export default function ExportModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    dialog.current!.showModal()
    const controller = new AbortController()
    const { layers, width, height, fps, duration, motionBlur, perspective, audio, setPlaying } = useStore.getState()
    setPlaying(false)
    exportMp4({ layers, width, height, fps, duration, motionBlur, perspective, audio: audio?.file, signal: controller.signal, onProgress: setProgress })
      .then(({ blob, silent }) => {
        if (controller.signal.aborted) return
        const url = URL.createObjectURL(blob)
        Object.assign(document.createElement('a'), { href: url, download: 'motion-workspace.mp4' }).click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
        onClose()
        if (audio && silent) alert(audio.file
          ? 'Exported without sound: this browser could not encode the audio as AAC.'
          : 'Exported without sound: relink the audio file in the Timeline, then export again.')
      })
      .catch((e: Error) => {
        if (controller.signal.aborted) return
        alert(`Export failed: ${e.message}`)
        onClose()
      })
    return () => controller.abort()
  }, [onClose])

  const percent = Math.round(progress * 100)
  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); onClose() }}
      className="m-auto w-80 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-4 text-neutral-300 backdrop:bg-black/70">
      <h2 className="mb-3 text-sm font-semibold">Exporting MP4</h2>
      <progress className="h-2 w-full accent-sky-500" value={progress} max={1} />
      <div className="mt-3 flex items-center justify-between">
        <span className="tabular-nums">{percent < 100 ? `${percent}%` : 'Finishing file…'}</span>
        <button onClick={onClose} className="rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]">Cancel</button>
      </div>
    </dialog>
  )
}
