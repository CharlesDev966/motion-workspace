export const BANDS = [['kick', 'Kick / Bass'], ['snare', 'Snare / Mid'], ['hat', 'Hi-Hat / High']] as const
export type Band = (typeof BANDS)[number][0]
export type Flux = Record<Band, Float32Array>
const HOP = 0.02

/** One pass over the samples: the rise in energy of each band every 20 ms. Only these small arrays are kept. */
export function bandFlux(channels: Float32Array[], rate: number): Flux {
  const size = Math.round(rate * HOP), frames = Math.floor(channels[0].length / size)
  const k = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate)
  const a = k(150), b = k(250), c = k(2500), d = k(6000)
  let k1 = 0, k2 = 0, mLow = 0, mHigh = 0, h = 0
  const out: Flux = { kick: new Float32Array(frames), snare: new Float32Array(frames), hat: new Float32Array(frames) }
  const last = [0, 0, 0]
  for (let i = 0; i < frames; i++) {
    let low = 0, mid = 0, high = 0
    for (let j = i * size; j < (i + 1) * size; j++) {
      let x = 0
      for (const ch of channels) x += ch[j]
      x /= channels.length
      k1 += a * (x - k1); k2 += a * (k1 - k2)
      mLow += b * (x - mLow); mHigh += c * (x - mHigh); h += d * (x - h)
      low += k2 * k2; mid += (mHigh - mLow) ** 2; high += (x - h) ** 2
    }
    ;[low, mid, high].forEach((sum, n) => {
      const e = Math.sqrt(sum / size)
      out[(['kick', 'snare', 'hat'] as const)[n]][i] = Math.max(0, e - last[n])
      last[n] = e
    })
  }
  return out
}

/** Peaks that stand out from the half second around them. sensitivity is 0..100, gap in seconds. */
export function pickBeats(flux: Float32Array, sensitivity: number, gap: number): number[] {
  let max = 0
  for (const v of flux) max = Math.max(max, v)
  if (max < 1e-4) return []
  const s = Math.min(1, Math.max(0, sensitivity / 100)), floor = max * (0.03 + 0.55 * (1 - s)), beats: number[] = []
  for (let i = 0; i < flux.length; i++) {
    const v = flux[i]
    if (v < floor || v < (flux[i - 1] ?? 0) || v < (flux[i + 1] ?? 0)) continue
    let sum = 0, n = 0
    for (let j = Math.max(0, i - 25); j < Math.min(flux.length, i + 26); j++, n++) sum += flux[j]
    const t = Math.round(i * HOP * 1000) / 1000
    if (v > (sum / n) * (2.2 - 1.2 * s) && (!beats.length || t - beats[beats.length - 1] >= gap - 1e-6)) beats.push(t)
  }
  return beats
}

/** From the median gap between beats, folded into 70–180. */
export function estimateBpm(beats: number[]) {
  if (beats.length < 3) return 0
  const gaps = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b)
  let bpm = 60 / gaps[Math.floor(gaps.length / 2)]
  while (bpm < 70) bpm *= 2
  while (bpm > 180) bpm /= 2
  return Math.round(bpm)
}

export async function analyseAudio(file: File) {
  const context = new AudioContext({ sampleRate: 22050 })
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    return bandFlux(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), buffer.sampleRate)
  } finally {
    await context.close() // the decoded buffer is dropped here
  }
}
