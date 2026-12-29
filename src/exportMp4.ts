import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { renderCanvas } from './render'
import { COMP, type Layer } from './store'

interface Options {
  layers: Layer[]; fps: number; duration: number
  signal: AbortSignal; onProgress: (ratio: number) => void
}

export const supportsWebCodecs = () => 'VideoEncoder' in window && 'VideoFrame' in window

export async function exportMp4({ layers, fps, duration, signal, onProgress }: Options): Promise<Blob> {
  const { width, height } = COMP
  // H.264 High, then Main, then Baseline (all level 4.0)
  let config: VideoEncoderConfig | undefined
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.420028']) {
    const candidate = { codec, width, height, framerate: fps, bitrate: 8_000_000 }
    if ((await VideoEncoder.isConfigSupported(candidate)).supported) { config = candidate; break }
  }
  if (!config) throw new Error('This browser cannot encode H.264 at 1920x1080. Try the latest Chrome or Edge.')

  const canvas = new OffscreenCanvas(width, height)
  // OffscreenCanvas has the same drawing methods renderCanvas uses
  const ctx = canvas.getContext('2d', { alpha: false }) as unknown as CanvasRenderingContext2D
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: fps },
    fastStart: 'in-memory',
  })
  let failure: Error | null = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { failure = e },
  })

  try {
    encoder.configure(config)
    const total = Math.round(duration * fps)
    for (let frame = 0; frame < total; frame++) {
      signal.throwIfAborted()
      if (failure) throw failure
      renderCanvas(ctx, layers, frame / fps, '#000000')
      const video = new VideoFrame(canvas, { timestamp: Math.round((frame * 1e6) / fps), duration: Math.round(1e6 / fps) })
      encoder.encode(video, { keyFrame: frame % (fps * 2) === 0 })
      video.close()
      onProgress((frame + 1) / total)
      // let the UI repaint, and don't queue frames faster than they encode
      do await new Promise((r) => setTimeout(r)); while (encoder.encodeQueueSize > 4 && !failure)
    }
    await encoder.flush()
    signal.throwIfAborted()
    if (failure) throw failure
    muxer.finalize()
    return new Blob([muxer.target.buffer], { type: 'video/mp4' })
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}
