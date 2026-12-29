import type { Layer } from './store'

const hash = (n: number, seed: number) => {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453
  return (v - Math.floor(v)) * 2 - 1
}
/** Smooth value noise in -1..1. */
function noise(u: number, seed: number) {
  const i = Math.floor(u), f = u - i, k = f * f * (3 - 2 * f)
  return hash(i, seed) * (1 - k) + hash(i + 1, seed) * k
}

/** Position offset at time t. Depends only on the layer and t, so preview and export match. */
export function wiggleOffset(l: Layer, t: number) {
  if (!l.wiggle) return { x: 0, y: 0 }
  const seed = [...l.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7)
  const u = t * l.wiggleFreq
  return { x: noise(u, seed) * l.wiggleAmp, y: noise(u, seed + 1) * l.wiggleAmp }
}
