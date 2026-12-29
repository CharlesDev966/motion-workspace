import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { releaseScratch, renderCanvas } from './render'
import { encodeAudio, type EncodedAudio } from './exportAudio'
import type { Layer } from './store'

interface Options {
  layers: Layer[]; width: number; height: number; fps: number; duration: number; motionBlur: boolean; perspective: number
  audio?: File
  signal: AbortSignal; onProgress: (ratio: number) => void
}

export const supportsWebCodecs = () => 'VideoEncoder' in window && 'VideoFrame' in window

export async function exportMp4({ layers, width, height, fps, duration, motionBlur, perspective, audio, signal, onProgress }: Options): Promise<{ blob: Blob; silent: boolean }> {
  // H.264 High, then Main, then Baseline (all level 4.0)
  let config: VideoEncoderConfig | undefined
  const level = width * height > 1920 * 1088 ? '33' : fps > 30 ? '2a' : '28'
  for (const codec of ['avc1.6400', 'avc1.4d00', 'avc1.4200'].map((c) => c + level)) {
    // grain is fine detail that changes under motion, and turns blocky at the usual rate
    const bitrate = layers.some((l) => l.visible && l.grain > 0) ? 16_000_000 : 8_000_000
    const candidate = { codec, width, height, framerate: fps, bitrate }
    if ((await VideoEncoder.isConfigSupported(candidate)).supported) { config = candidate; break }
  }
  if (!config) throw new Error(`This browser cannot encode H.264 at ${width}x${height}. Try the latest Chrome or Edge.`)

  // audio goes first, so a failure can still produce a video-only file
  let sound: EncodedAudio[] | null = null
  if (audio) {
    try {
      sound = await encodeAudio(audio, duration, signal)
    } catch (e) {
      signal.throwIfAborted()
      console.warn('Audio export failed', e)
    }
  }
  signal.throwIfAborted()

  const canvas = new OffscreenCanvas(width, height)
  // OffscreenCanvas has the same drawing methods renderCanvas uses
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: fps },
    ...(sound && { audio: { codec: 'aac' as const, numberOfChannels: 2, sampleRate: 44100 } }),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  })
  let failure: Error | null = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { failure = e },
  })

  try {
    encoder.configure(config)
    let next = 0 // next audio chunk to write
    const total = Math.round(duration * fps)
    for (let frame = 0; frame < total; frame++) {
      signal.throwIfAborted()
      if (failure) throw failure
      renderCanvas(ctx, layers, frame / fps, '#000000', 1, motionBlur, false, perspective, true)
      const video = new VideoFrame(canvas, { timestamp: Math.round((frame * 1e6) / fps), duration: Math.round(1e6 / fps) })
      try { encoder.encode(video, { keyFrame: frame % (fps * 2) === 0 }) } finally { video.close() }
      // interleave the audio that belongs up to this frame
      while (sound && next < sound.length && sound[next].chunk.timestamp <= (frame * 1e6) / fps) {
        muxer.addAudioChunk(sound[next].chunk, sound[next].meta)
        next++
      }
      onProgress((frame + 1) / total)
      // let the UI repaint, and don't queue frames faster than they encode
      do await new Promise((r) => setTimeout(r)); while (encoder.encodeQueueSize > 4 && !failure)
    }
    await encoder.flush()
    signal.throwIfAborted()
    if (failure) throw failure
    while (sound && next < sound.length) {
      muxer.addAudioChunk(sound[next].chunk, sound[next].meta)
      next++
    }
    muxer.finalize()
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), silent: !sound }
  } finally {
    if (encoder.state !== 'closed') encoder.close()
    releaseScratch()
    canvas.width = canvas.height = 0 // release the pixel buffer
  }
}
