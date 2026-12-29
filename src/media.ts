import { beatEnvelope } from './motion'
import { relink } from './history'
import { useStore } from './store'

export async function importImage(file: File, relinkId?: string) {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.src = url
  try {
    await img.decode()
    if (relinkId) relink(relinkId, img)
    else useStore.getState().addImage(img, file.name)
  } catch {
    URL.revokeObjectURL(url)
    alert('That image could not be loaded.')
  }
}

const BARS = 150

export async function importAudio(file: File) {
  // a low sample rate keeps the temporary decoded buffer small
  const context = new AudioContext({ sampleRate: 8000 })
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    const data = buffer.getChannelData(0)
    // the bars cover the composition, so they line up with the ruler
    const size = (useStore.getState().duration * buffer.sampleRate) / BARS
    const peaks = Array.from({ length: BARS }, (_, i) => {
      let peak = 0
      for (let j = Math.floor(i * size); j < Math.min(data.length, (i + 1) * size); j++) peak = Math.max(peak, Math.abs(data[j]))
      return peak
    })
    useStore.getState().setAudio({ file, name: file.name, url: URL.createObjectURL(file), peaks, envelope: beatEnvelope(data, buffer.sampleRate) })
  } catch {
    alert('That audio file could not be decoded.')
  } finally {
    await context.close() // the AudioBuffer goes out of scope here
  }
}
