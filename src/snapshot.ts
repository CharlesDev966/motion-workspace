import { releaseScratch, renderCanvas } from './render'
import { useStore } from './store'

export function savePng() {
  const { layers, currentTime, width, height, motionBlur, perspective } = useStore.getState()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  renderCanvas(canvas.getContext('2d')!, layers, currentTime, '#000000', 1, motionBlur, false, perspective, true)
  releaseScratch()
  canvas.toBlob((blob) => {
    canvas.width = canvas.height = 0 // releases the pixel buffer
    if (!blob) return alert('Could not create the PNG.')
    const url = URL.createObjectURL(blob)
    Object.assign(document.createElement('a'), { href: url, download: `frame-${currentTime.toFixed(2)}s.png` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }, 'image/png')
}
