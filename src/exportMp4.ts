import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { renderCanvas } from './render'
import type { Layer } from './store'

interface Options {
  layers: Layer[]; width: number; height: number; fps: number; duration: number; motionBlur: boolean
  signal: AbortSignal; onProgress: (ratio: number) => void
}

export const supportsWebCodecs = () => 'VideoEncoder' in window && 'VideoFrame' in window

export async function exportMp4({ layers, width, height, fps, duration, motionBlur, signal, onProgress }: Options): Promise<Blob> {
  // H.264 High, then Main, then Baseline (all level 4.0)
  let config: VideoEncoderConfig | undefined
  const level = width * height > 1920 * 1088 ? '33' : fps > 30 ? '2a' : '28'
  for (const codec of ['avc1.6400', 'avc1.4d00', 'avc1.4200'].map((c) => c + level)) {
    const candidate = { codec, width, height, framerate: fps, bitrate: 8_000_000 }
    if ((await VideoEncoder.isConfigSupported(candidate)).supported) { config = candidate; break }
  }
  if (!config) throw new Error(`This browser cannot encode H.264 at ${width}x${height}. Try the latest Chrome or Edge.`)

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
      renderCanvas(ctx, layers, frame / fps, '#000000', 1, motionBlur)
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
