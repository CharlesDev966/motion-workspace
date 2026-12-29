import { valueAt, type Keyframe } from './animate'

type P = [name: string, min: number, max: number, start: number]
const def = (label: string, group: string, params: P[], colors: Record<string, string> = {}, pixel = false) => ({ label, group, params, colors, pixel })
const B = 'Blur & Sharpen', S = 'Stylize & Glow', D = 'Distort & Transform', C = 'Color Correction'

export const EFFECTS = {
  blur: def('Gaussian Blur', B, [['Radius', 0, 40, 10]]),
  streak: def('Directional Motion Streak', B, [['Distance', 0, 200, 40], ['Angle', 0, 360, 0]]),
  glow: def('Outer Glow', S, [['Intensity', 0, 3, 1.5], ['Radius', 0, 100, 30]], { Color: '#ff8a3d' }),
  chroma: def('Chromatic Aberration', S, [['Offset X', -40, 40, 8], ['Offset Y', -40, 40, 0], ['Angle', 0, 360, 0]], {}, true),
  halftone: def('Halftone Dots', S, [['Dot Size', 4, 40, 12], ['Contrast', 0.5, 3, 1.2]], {}, true),
  mosaic: def('Mosaic / Pixelate', S, [['Block Size', 2, 60, 14]]),
  posterize: def('Posterize', S, [['Levels', 2, 16, 4]], {}, true),
  vignette: def('Vignette', S, [['Darkness', 0, 100, 60], ['Feather', 0, 100, 50]]),
  wave: def('Wave Warp', D, [['Wave Height', 0, 80, 18], ['Wave Width', 20, 600, 160], ['Speed', 0, 5, 1]], {}, true),
  mirrorH: def('Horizontal Mirror', D, []),
  mirrorV: def('Vertical Mirror', D, []),
  jitter: def('Turbulent Jitter', D, [['Amount', 0, 30, 6], ['Speed', 0, 5, 1]]),
  tone: def('Brightness / Contrast', C, [['Brightness', 0, 300, 120], ['Contrast', 0, 200, 110]]),
  huesat: def('Hue / Saturation', C, [['Hue', 0, 360, 40], ['Saturation', 0, 200, 120]]),
  duotone: def('Duotone Tint', C, [['Amount', 0, 100, 100]], { Shadows: '#1e1b4b', Highlights: '#ffb86b' }, true),
}
export type EffectType = keyof typeof EFFECTS
export interface Effect { id: string; type: EffectType; on: boolean; open: boolean; params: Record<string, number>; colors: Record<string, string>; keys: Record<string, Keyframe[]> }

export const makeEffect = (type: EffectType): Effect => ({
  id: crypto.randomUUID(), type, on: true, open: true, keys: {}, colors: { ...EFFECTS[type].colors },
  params: Object.fromEntries(EFFECTS[type].params.map(([n, , , v]) => [n, v])),
})
export const valueOf = (e: Effect, name: string, time: number) => e.keys[name]?.length ? valueAt(e.keys[name], time) : e.params[name]

/** Keep only well-formed effects from a saved file. */
export const readEffects = (raw: unknown): Effect[] => !Array.isArray(raw) ? [] : raw.filter((e) => Object.hasOwn(EFFECTS, e?.type)).map((e) => {
  const clean = makeEffect(e.type)
  for (const [n, min, max] of EFFECTS[clean.type].params) {
    if (Number.isFinite(e.params?.[n])) clean.params[n] = Math.min(max, Math.max(min, e.params[n]))
    const keys = Array.isArray(e.keys?.[n]) ? e.keys[n].filter((k: Keyframe) => Number.isFinite(k?.time) && Number.isFinite(k.value)) : []
    if (keys.length) clean.keys[n] = keys
  }
  for (const n of Object.keys(clean.colors)) if (/^#[0-9a-f]{6}$/i.test(e.colors?.[n])) clean.colors[n] = e.colors[n]
  return { ...clean, on: e.on !== false, open: e.open !== false }
})

// the one scratch canvas every effect shares
let offscreenEffectCanvas: OffscreenCanvas | null = null
export function releaseEffects() {
  if (offscreenEffectCanvas) offscreenEffectCanvas.width = offscreenEffectCanvas.height = 0
  offscreenEffectCanvas = null
}

export interface Box { x: number; y: number; w: number; h: number } // the layer's place, in canvas pixels
const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** Run a layer's effect stack over `ctx` in place. `unit` is canvas pixels per composition pixel. */
export function applyEffects(ctx: CanvasRenderingContext2D, effects: Effect[], time: number, unit: number, box: Box, draft: boolean, final: boolean) {
  const { width: W, height: H } = ctx.canvas
  for (const e of effects) {
    const spec = EFFECTS[e.type]
    if (!e.on || (draft && spec.pixel)) continue
    const v = spec.params.map(([n]) => valueOf(e, n, time))
    const k = spec.pixel && !final ? 0.5 : 1, w = Math.ceil(W * k), h = Math.ceil(H * k), u = unit * k
    offscreenEffectCanvas ??= new OffscreenCanvas(w, h)
    const c = offscreenEffectCanvas
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h })
    const s = c.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D
    s.clearRect(0, 0, w, h)
    s.drawImage(ctx.canvas, 0, 0, w, h)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.shadowColor = 'transparent'
    const clear = () => ctx.clearRect(0, 0, W, H)
    const put = (x = 0, y = 0) => ctx.drawImage(c, x, y, W, H)
    const filtered = (filter: string) => { clear(); ctx.filter = filter; put() }
    if (e.type === 'blur') filtered(`blur(${v[0] * unit}px)`)
    else if (e.type === 'tone') filtered(`brightness(${v[0]}%) contrast(${v[1]}%)`)
    else if (e.type === 'huesat') filtered(`hue-rotate(${v[0]}deg) saturate(${v[1]}%)`)
    else if (e.type === 'streak') {
      const d = v[0] * unit, a = (v[1] * Math.PI) / 180
      clear()
      ctx.globalCompositeOperation = 'lighter' // 12 equal samples add up to the original strength
      ctx.globalAlpha = 1 / 12
      for (let i = 0; i < 12; i++) { const t = i / 11 - 0.5; put(Math.cos(a) * d * t, Math.sin(a) * d * t) }
    } else if (e.type === 'glow') {
      ctx.globalCompositeOperation = 'lighter'
      ctx.shadowColor = e.colors.Color
      ctx.shadowBlur = v[1] * unit
      for (let left = v[0]; left > 0; left--) { ctx.globalAlpha = Math.min(1, left); put() }
      ctx.shadowColor = 'transparent'
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      put()
    } else if (e.type === 'mosaic') {
      const size = Math.max(2, v[0] * unit), mw = Math.max(1, Math.round(W / size)), mh = Math.max(1, Math.round(H / size))
      s.clearRect(0, 0, w, h)
      s.drawImage(ctx.canvas, 0, 0, mw, mh)
      clear()
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(c, 0, 0, mw, mh, 0, 0, W, H)
    } else if (e.type === 'vignette') {
      const r = Math.max(1, Math.hypot(box.w, box.h) / 2)
      const g = ctx.createRadialGradient(box.x, box.y, r * (1 - v[1] / 100) * 0.9, box.x, box.y, r)
      g.addColorStop(0, '#0000')
      g.addColorStop(1, `rgba(0,0,0,${v[0] / 100})`)
      ctx.globalCompositeOperation = 'source-atop'
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    } else if (e.type === 'mirrorH' || e.type === 'mirrorV') {
      const flat = e.type === 'mirrorH', at = Math.round(flat ? box.x : box.y)
      ctx.beginPath()
      if (flat) ctx.rect(at, 0, W - at, H)
      else ctx.rect(0, at, W, H - at)
      ctx.clip()
      clear()
      ctx.translate(flat ? at * 2 : 0, flat ? 0 : at * 2)
      ctx.scale(flat ? -1 : 1, flat ? 1 : -1)
      put()
    } else if (e.type === 'wave' || e.type === 'jitter') {
      // shift thin horizontal strips; a pure function of time, so export matches preview
      const strip = Math.max(1, Math.round((e.type === 'wave' ? 4 : 6) * u))
      clear()
      for (let y = 0; y < h; y += strip) {
        const dx = e.type === 'wave'
          ? Math.sin((y / (v[1] * u)) * Math.PI * 2 + time * v[2] * Math.PI * 2) * v[0] * u
          : (noise(y, Math.floor(time * v[1] * 12)) - 0.5) * 2 * v[0] * u
        ctx.drawImage(c, 0, y, w, strip, dx / k, y / k, W, strip / k)
      }
    } else if (e.type === 'halftone') {
      const data = s.getImageData(0, 0, w, h).data, cell = Math.max(3, v[0] * u)
      clear()
      ctx.scale(1 / k, 1 / k)
      for (let y = cell / 2; y < h; y += cell)
        for (let x = cell / 2; x < w; x += cell) {
          const i = (Math.floor(y) * w + Math.floor(x)) * 4
          if (!data[i + 3]) continue
          const lum = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255
          ctx.fillStyle = `rgba(${data[i]},${data[i + 1]},${data[i + 2]},${data[i + 3] / 255})`
          ctx.beginPath()
          ctx.arc(x, y, cell * 0.68 * Math.sqrt(Math.min(1, Math.max(0.08, (lum - 0.5) * v[1] + 0.5))), 0, Math.PI * 2)
          ctx.fill()
        }
    } else {
      const image = s.getImageData(0, 0, w, h), d = image.data
      if (e.type === 'posterize') {
        const step = 255 / (Math.round(v[0]) - 1)
        for (let i = 0; i < d.length; i += 4) for (let j = i; j < i + 3; j++) d[j] = Math.round(d[j] / step) * step
      } else if (e.type === 'duotone') {
        const lo = rgb(e.colors.Shadows), hi = rgb(e.colors.Highlights), mix = v[0] / 100
        for (let i = 0; i < d.length; i += 4) {
          const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255
          for (let j = 0; j < 3; j++) d[i + j] += (lo[j] + (hi[j] - lo[j]) * lum - d[i + j]) * mix
        }
      } else { // red slides one way, green and blue (cyan) the other
        const a = (v[2] * Math.PI) / 180
        const dx = Math.round((v[0] * Math.cos(a) - v[1] * Math.sin(a)) * u), dy = Math.round((v[0] * Math.sin(a) + v[1] * Math.cos(a)) * u)
        const from = d.slice()
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4
            const r = (Math.min(h - 1, Math.max(0, y - dy)) * w + Math.min(w - 1, Math.max(0, x - dx))) * 4
            const b = (Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))) * 4
            const ra = from[r + 3], ca = from[b + 3], alpha = Math.max(ra, ca)
            d[i] = alpha ? (from[r] * ra) / alpha : 0
            d[i + 1] = alpha ? (from[b + 1] * ca) / alpha : 0
            d[i + 2] = alpha ? (from[b + 2] * ca) / alpha : 0
            d[i + 3] = alpha
          }
      }
      s.putImageData(image, 0, 0)
      clear()
      put()
    }
    ctx.restore()
  }
}
