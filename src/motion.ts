import { useStore, type Layer } from './store'

export const ENVELOPE_RATE = 60

/** Bass energy 60 times a second (0..1) with an instant attack and soft release. */
export function beatEnvelope(data: Float32Array, sampleRate: number) {
  const size = sampleRate / ENVELOPE_RATE, alpha = 1 - Math.exp((-2 * Math.PI * 150) / sampleRate)
  let low = 0
  const rms = Array.from({ length: Math.floor(data.length / size) }, (_, i) => {
    let sum = 0, n = 0
    for (let j = Math.floor(i * size); j < (i + 1) * size; j++, n++) { low += alpha * (data[j] - low); sum += low * low }
    return Math.sqrt(sum / n)
  })
  const sorted = [...rms].sort((a, b) => a - b), at = (p: number) => sorted[Math.floor((sorted.length - 1) * p)] ?? 0
  const floor = at(0.3), range = at(0.98) - floor || 1
  let held = 0
  return rms.map((v) => (held = Math.max(Math.min(1, Math.max(0, (v - floor) / range)), held * 0.86)))
}

/** 0..1 at time t: a pure lookup, so preview and export agree frame for frame. */
export function beatAt(t: number) {
  const env = useStore.getState().audio?.envelope
  if (!env) return 0
  const i = t * ENVELOPE_RATE, a = env[Math.floor(i)] ?? 0
  return a + ((env[Math.ceil(i)] ?? 0) - a) * (i % 1)
}

export function pulse(l: Layer, t: number): Layer {
  if (!l.react) return l
  const e = (beatAt(t) * l.reactAmount) / 100
  if (!e) return l
  if (l.reactTarget === 'bounce') return { ...l, y: l.y - 80 * e }
  if (l.reactTarget === 'glow') return { ...l, shadow: true, shadowBlur: (l.shadow ? l.shadowBlur : 0) + 70 * e }
  return { ...l, scale: l.scale * (1 + 0.25 * e) }
}

/** The layer's repeater copies, back to front so the original stays on top. Nothing is added to the store. */
export function eachCopy(l: Layer, draw: (copy: Layer) => void) {
  const n = l.repeat ? Math.min(24, Math.max(1, Math.round(l.repCopies))) : 1
  if (n === 1 && !(l.repeat && l.repMode === 'radial')) return draw(l)
  for (let i = n - 1; i >= 0; i--) {
    const opacity = l.opacity * (1 - ((l.repFalloff / 100) * i) / Math.max(1, n - 1))
    if (opacity <= 0) continue
    if (l.repMode === 'radial') {
      const turn = (i * 360) / n, a = ((l.repStart + turn) * Math.PI) / 180
      draw({ ...l, opacity, x: l.x + Math.cos(a) * l.repRadius * l.scale, y: l.y + Math.sin(a) * l.repRadius * l.scale, rotation: l.rotation + l.repStart + turn })
    } else draw({ ...l, opacity, x: l.x + i * l.repX, y: l.y + i * l.repY, scale: l.scale * Math.max(0, 1 + (i * l.repScale) / 100), rotation: l.rotation + i * l.repRotate })
  }
}
