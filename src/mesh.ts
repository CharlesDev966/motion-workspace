import type { Layer } from './store'

export interface Blob_ { color: string; x: number; y: number; radius: number; hard?: boolean } // hard: a crisp orb rather than a soft aura; x, y from the centre, in frame widths/heights
export const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
export const DEFAULT_BLOBS: Blob_[] = [
  { color: '#ff4a1c', x: 0.3, y: -0.2, radius: 0.45 },
  { color: '#9aa8e8', x: -0.32, y: 0.25, radius: 0.45 },
  { color: '#ff7a45', x: 0.1, y: 0.4, radius: 0.35 },
]

const TILE = 384 // soft clouds survive upscaling, so a small texture is enough
let tile: OffscreenCanvas | null = null
let cached: { key: string; pattern: CanvasPattern } | null = null

/** Where the blobs are at time t. Drift is a pure function of time, so preview and export match. */
function blobsAt(l: Layer, time: number) {
  if (!l.flow) return l.blobs
  return l.blobs.map((b, i) => {
    const phase = i * 2.1, a = time * l.driftSpeed * 0.9 * (i % 2 ? -1 : 1) + phase
    return { ...b, x: b.x + 0.09 * (Math.cos(a) - Math.cos(phase)), y: b.y + 0.09 * (Math.sin(a) - Math.sin(phase)) }
  })
}

/**
 * The mesh as one pattern, so a shape is filled in a single draw (opacity, mattes and shadows stay correct).
 * w and h are the frame the blobs are placed in; the texture reaches `half` layer units each way from the centre.
 */
export function meshFill(ctx: CanvasRenderingContext2D, l: Layer, w: number, h: number, time: number) {
  const side = Math.max(w, h), half = side * 1.5, blobs = blobsAt(l, time)
  const key = JSON.stringify([l.baseColor, blobs, w, h])
  if (cached?.key !== key) {
    tile ??= new OffscreenCanvas(TILE, TILE)
    const t = tile.getContext('2d')!, k = TILE / (half * 2)
    t.fillStyle = l.baseColor
    t.fillRect(0, 0, TILE, TILE)
    for (const b of blobs) {
      const x = TILE / 2 + b.x * w * k, y = TILE / 2 + b.y * h * k
      const g = t.createRadialGradient(x, y, 0, x, y, Math.max(0.01, b.radius * side * k))
      // a long soft tail, so the clouds have no visible rim
      for (const [stop, alpha] of b.hard ? [[0, 'ff'], [0.82, 'ff'], [1, '00']] as const : [[0, 'ff'], [0.25, 'e6'], [0.5, '99'], [0.75, '38'], [1, '00']] as const) g.addColorStop(stop, b.color + alpha)
      t.fillStyle = g
      t.fillRect(0, 0, TILE, TILE)
    }
    const pattern = ctx.createPattern(tile, 'no-repeat')!
    pattern.setTransform(new DOMMatrix().translate(-half, -half).scale(1 / k))
    cached = { key, pattern }
  }
  return { pattern: cached.pattern, half }
}

let noise: OffscreenCanvas | null = null
/** 128x128 grey noise, built once. Seeded, so every render and export gets the same grain. */
export function grainTile() {
  if (noise) return noise
  noise = new OffscreenCanvas(128, 128)
  const c = noise.getContext('2d')!, image = c.createImageData(128, 128)
  let seed = 7
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 48271) % 2147483647
    image.data.fill(seed % 256, i, i + 3)
    image.data[i + 3] = 255
  }
  c.putImageData(image, 0, 0)
  return noise
}

export function releaseMesh() {
  if (tile) tile.width = tile.height = 0
  tile = cached = null
}

/** Fluted glass: each horizontal bar re-samples the mesh squeezed like a cylindrical lens, then gets a shadow and a highlight. */
export function drawRibs(ctx: CanvasRenderingContext2D, pattern: CanvasPattern, half: number, ribs: number, height: number, reach: number) {
  const bar = height / ribs, base = new DOMMatrix().translate(-half, -half).scale((half * 2) / TILE)
  ctx.save()
  ctx.clip()
  ctx.shadowColor = 'transparent'
  for (let i = Math.floor(-reach / bar); i * bar < reach; i++) {
    const top = i * bar, mid = top + bar / 2
    pattern.setTransform(new DOMMatrix().translate(0, mid).scale(1, 0.4).translate(0, -mid).multiply(base))
    ctx.fillStyle = pattern
    ctx.fillRect(-half, top, half * 2, bar + 0.5)
    const shade = ctx.createLinearGradient(0, top, 0, top + bar)
    for (const [stop, color] of [[0, '#00000080'], [0.35, '#00000000'], [0.75, '#ffffff24'], [1, '#00000066']] as const) shade.addColorStop(stop, color)
    ctx.fillStyle = shade
    ctx.fillRect(-half, top, half * 2, bar + 0.5)
  }
  ctx.restore()
  pattern.setTransform(base) // the pattern is cached, so put it back
}
