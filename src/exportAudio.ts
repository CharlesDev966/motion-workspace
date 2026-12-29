const SAMPLE_RATE = 44100, CHANNELS = 2, BLOCK = 4096

export interface EncodedAudio { chunk: EncodedAudioChunk; meta?: EncodedAudioChunkMetadata }

/** Decode, trim to `duration` and encode as AAC. Returns null if this browser has no AAC encoder. */
export async function encodeAudio(file: File, duration: number, signal: AbortSignal): Promise<EncodedAudio[] | null> {
  if (!('AudioEncoder' in window)) return null
  const config = { codec: 'mp4a.40.2', sampleRate: SAMPLE_RATE, numberOfChannels: CHANNELS, bitrate: 128_000 }
  if (!(await AudioEncoder.isConfigSupported(config)).supported) return null

  // the offline context resamples to 44.1kHz, mixes to stereo and cuts at `duration`
  const context = new OfflineAudioContext(CHANNELS, Math.ceil(duration * SAMPLE_RATE), SAMPLE_RATE)
  let source: AudioBufferSourceNode | null = context.createBufferSource()
  source.buffer = await context.decodeAudioData(await file.arrayBuffer())
  source.connect(context.destination)
  source.start()
  let buffer: AudioBuffer | null = await context.startRendering()
  source.disconnect()
  source = null // drops the full-length decoded file

  const chunks: EncodedAudio[] = []
  let failure: Error | null = null
  const encoder = new AudioEncoder({
    output: (chunk, meta) => chunks.push({ chunk, meta }),
    error: (e) => { failure = e },
  })
  try {
    encoder.configure(config)
    for (let start = 0; start < buffer.length; start += BLOCK) {
      signal.throwIfAborted()
      if (failure) throw failure
      const frames = Math.min(BLOCK, buffer.length - start)
      const data = new Float32Array(frames * CHANNELS)
      for (let c = 0; c < CHANNELS; c++) data.set(buffer.getChannelData(c).subarray(start, start + frames), c * frames)
      const audio = new AudioData({
        format: 'f32-planar', sampleRate: SAMPLE_RATE, numberOfChannels: CHANNELS,
        numberOfFrames: frames, timestamp: Math.round((start * 1e6) / SAMPLE_RATE), data,
      })
      try { encoder.encode(audio) } finally { audio.close() }
      while (encoder.encodeQueueSize > 8 && !failure) await new Promise((r) => setTimeout(r))
    }
    await encoder.flush()
    if (failure) throw failure
    return chunks
  } finally {
    buffer = null // release the PCM before video encoding starts
    if (encoder.state !== 'closed') encoder.close()
  }
}
