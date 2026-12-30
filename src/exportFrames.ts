import { releaseScratch, renderCanvas } from './render'
import { findBackdrop } from './backdrops'
import { createGif } from './utils/gifEncoder'
import { createZip } from './utils/zip'
import type { Layer } from './store'

export interface FrameJob {
  format: 'gif' | 'png' | 'zip'
  layers: Layer[]; width: number; height: number; scale: number; fps: number; start: number; end: number
  motionBlur: boolean; perspective: number; transparent: boolean; loop: 'infinite' | 'once'; dither: boolean
  signal: AbortSignal; onProgress: (done: number, total: number) => void
}

/** Renders one frame at a time on a single canvas. For 'png', `start` is the frame saved. */
export async function exportFrames(job: FrameJob): Promise<Blob> {
  const { format, fps, start, signal, scale } = job
  const transparent = format !== 'gif' || job.transparent
  const backdrop = findBackdrop(job.layers)
  const layers = transparent ? job.layers.map((l) => (l === backdrop || l.backdrop ? { ...l, visible: false } : l)) : job.layers
  const width = Math.round(job.width * scale), height = Math.round(job.height * scale)
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as unknown as CanvasRenderingContext2D
  const total = format === 'png' ? 1 : Math.max(1, Math.round((job.end - start) * fps))
  const gif = format === 'gif' ? createGif({ width, height, loop: job.loop, transparent, dither: job.dither }) : null
  const zip = format === 'zip' ? createZip() : null
  try {
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted()
      renderCanvas(ctx, layers, start + i / fps, transparent ? '' : '#000000', scale, job.motionBlur, false, job.perspective, true)
      // GIF delays are whole centiseconds: rounding the running time keeps the total length right
      if (gif) gif.addFrame(ctx.getImageData(0, 0, width, height), Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps))
      else {
        const png = await canvas.convertToBlob({ type: 'image/png' })
        if (!zip) return png
        await zip.add(`frame-${String(i + 1).padStart(4, '0')}.png`, png)
      }
      job.onProgress(i + 1, total)
      await new Promise((r) => setTimeout(r, 0))
    }
    signal.throwIfAborted()
    return (gif ?? zip!).finish()
  } finally {
    releaseScratch()
    canvas.width = canvas.height = 0
  }
}
