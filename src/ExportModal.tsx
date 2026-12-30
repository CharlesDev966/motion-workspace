import { useEffect, useRef, useState } from 'react'
import { exportMp4, supportsWebCodecs } from './exportMp4'
import { exportFrames } from './exportFrames'
import { useStore } from './store'

type Format = 'mp4' | 'gif' | 'png' | 'zip'
const box = 'rounded border border-[#2a2a2a] bg-[#161616] px-2 py-1'
const button = 'rounded border border-[#2a2a2a] px-3 py-1.5 hover:bg-[#2a2a2a]'
const sizeText = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`)

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string, boolean?][] }) {
  return (
    <label className="flex items-center justify-between gap-3">
      {label}
      <select className={`${box} w-56`} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text, off]) => <option key={v} value={v} disabled={off}>{text}</option>)}
      </select>
    </label>
  )
}

export default function ExportModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const controller = useRef<AbortController>(null)
  const project = useRef(useStore.getState()).current
  const { width, height, duration, currentTime } = project
  const selected = project.layers.find((l) => l.id === project.selectedId)
  const [format, setFormat] = useState<Format>(supportsWebCodecs() ? 'mp4' : 'gif')
  const [size, setSize] = useState('512')
  const [fps, setFps] = useState('15')
  const [background, setBackground] = useState('keep')
  const [dither, setDither] = useState('smooth')
  const [range, setRange] = useState('full')
  const [loop, setLoop] = useState<'infinite' | 'once'>('infinite')
  const [busy, setBusy] = useState<{ ratio: number; text: string } | null>(null)
  const [result, setResult] = useState<{ url: string; name: string; bytes: number; note?: string } | null>(null)

  useEffect(() => {
    dialog.current!.showModal()
    project.setPlaying(false)
    return () => controller.current?.abort()
  }, [project])
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url) }, [result])

  const sequence = format === 'gif' || format === 'zip'
  const scale = !sequence || size === 'full' ? 1 : Math.min(1, Number(size) / Math.max(width, height))
  const clip = range === 'layer' && selected
  const start = clip ? Math.max(0, selected.inPoint) : 0
  const end = clip ? Math.min(duration, selected.outPoint) : duration
  const frames = Math.max(1, Math.round((end - start) * Number(fps)))
  // rough guide only: real size depends on how much detail and movement there is
  const estimate = width * height * scale * scale * frames * (format === 'zip' ? 0.5 : dither === 'smooth' ? 0.3 : 0.1)
  const risk = estimate < 3e7 ? ['text-emerald-400', 'safe on 4 GB'] : estimate < 1.2e8 ? ['text-amber-400', 'large'] : ['text-red-400', 'may run out of memory']

  async function run() {
    const abort = (controller.current = new AbortController())
    const { signal } = abort
    const { layers, motionBlur, perspective, audio } = project
    setResult(null)
    setBusy({ ratio: 0, text: 'Preparing…' })
    try {
      let blob: Blob, note: string | undefined
      if (format === 'mp4') {
        const out = await exportMp4({ layers, width, height, fps: project.fps, duration, motionBlur, perspective, audio: audio?.file, signal,
          onProgress: (ratio) => setBusy({ ratio, text: `Encoding MP4 ${Math.round(ratio * 100)}%` }) })
        blob = out.blob
        if (audio && out.silent) note = audio.file ? 'No sound: this browser could not encode AAC audio.' : 'No sound: relink the audio file in the Timeline.'
      } else {
        blob = await exportFrames({ format, layers, width, height, scale, fps: Number(fps), start: format === 'png' ? currentTime : start, end,
          motionBlur, perspective, transparent: background === 'clear', loop, dither: dither === 'smooth', signal,
          onProgress: (done, total) => setBusy({ ratio: done / total, text: `Encoding ${format === 'gif' ? 'GIF' : 'PNG'} frame ${done} / ${total}…` }) })
      }
      if (signal.aborted) return
      const name = { mp4: 'motion-workspace.mp4', gif: 'motion-workspace.gif', png: `frame-${currentTime.toFixed(2)}s.png`, zip: 'motion-frames.zip' }[format]
      const url = URL.createObjectURL(blob)
      Object.assign(document.createElement('a'), { href: url, download: name }).click()
      setResult({ url, name, bytes: blob.size, note })
    } catch (e) {
      if (!signal.aborted) alert(`Export failed: ${(e as Error).message}`)
    }
    if (controller.current === abort) setBusy(null)
  }

  const cancel = () => { controller.current?.abort(); setBusy(null) }

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); onClose() }}
      className="m-auto max-h-[90vh] w-96 overflow-auto rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-4 text-xs text-neutral-300 backdrop:bg-black/70">
      <h2 className="mb-3 text-sm font-semibold">Export</h2>
      <fieldset disabled={!!busy} className="flex flex-col gap-2 disabled:opacity-50">
        <Pick label="Format" value={format} onChange={(v) => { setFormat(v as Format); setResult(null) }} options={[
          ['mp4', 'MP4 video (H.264)', !supportsWebCodecs()], ['gif', 'Animated GIF / sticker'], ['png', 'Transparent PNG (this frame)'], ['zip', 'Transparent PNG sequence (.zip)']]} />
        {sequence && <>
          <Pick label="Size" value={size} onChange={setSize} options={[['512', '512px sticker (fastest)'], ['720', '720px social'], ['full', `Original ${width}×${height}`]]} />
          <Pick label="Frame rate" value={fps} onChange={setFps} options={['12', '15', '24', '30'].map((f) => [f, `${f} fps`])} />
          <Pick label="Range" value={range} onChange={setRange} options={[['full', 'Full composition'], ['layer', 'Selected layer in–out', !selected]]} />
        </>}
        {format === 'gif' && <>
          <Pick label="Background" value={background} onChange={setBackground} options={[['keep', 'Keep composition background'], ['clear', 'Transparent sticker (alpha)']]} />
          <Pick label="Dithering" value={dither} onChange={setDither} options={[['smooth', 'Smooth (dithered)'], ['flat', 'Crisp flat (vector and text)']]} />
          <Pick label="Loop" value={loop} onChange={(v) => setLoop(v as 'infinite' | 'once')} options={[['infinite', 'Forever'], ['once', 'Play once']]} />
        </>}
      </fieldset>
      {sequence && <p className="mt-2">{frames} frames, roughly {sizeText(estimate)} <span className={risk[0]}>({risk[1]})</span></p>}
      {busy && <div className="mt-3"><progress className="h-2 w-full accent-sky-500" value={busy.ratio} max={1} /><p className="tabular-nums">{busy.text}</p></div>}
      {result && (
        <div className="mt-3 flex items-center gap-3">
          {/\.(gif|png)$/.test(result.name) && <img src={result.url} alt="Preview of the export" className="max-h-24 max-w-32 bg-[repeating-conic-gradient(#333_0_25%,#222_0_50%)] bg-[length:16px_16px]" />}
          <p>Downloaded {result.name}, {sizeText(result.bytes)}. {result.note}</p>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        {busy ? <button className={button} onClick={cancel}>Cancel</button> : <>
          <button className={button} onClick={onClose}>Close</button>
          <button className={`${button} bg-sky-600 text-white hover:bg-sky-500`} onClick={run}>Export</button>
        </>}
      </div>
    </dialog>
  )
}
