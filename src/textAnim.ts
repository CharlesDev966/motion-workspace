import type { Layer } from './store'
import { measureRoute } from './textPath'

export const TEXT_ANIMS = [['none', 'None'], ['typewriter', 'Typewriter'], ['fadeUp', 'Fade Up'], ['fadeDown', 'Fade Down'], ['slideLeft', 'Slide Left'],
  ['slideRight', 'Slide Right'], ['popScale', 'Pop Scale'], ['blurReveal', 'Blur Reveal'], ['flipUp', '3D Flip Up'], ['wave', 'Wave Bounce'],
  ['glitch', 'Glitch Flicker'], ['tracking', 'Tracking Expand'], ['slam', 'Drop Slam']] as const
export type TextAnim = (typeof TEXT_ANIMS)[number][0]
export type AnimBy = 'character' | 'word' | 'line'

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const out = (p: number) => 1 - (1 - p) ** 3
const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }

/** Draw a text layer's glyphs around (0, 0). A pure function of time, so preview and export match. `pixels` is canvas pixels per layer unit. */
export function drawText(ctx: CanvasRenderingContext2D, l: Layer, time: number, pixels: number, widths: number[],
  type: { digit: number; width: (text: string) => number }, fit: number, draft: boolean,
  paintAt?: (local: (x: number, y: number) => [number, number]) => string | CanvasGradient) {
  const lines = l.text.split('\n'), size = l.fontSize, step = size * l.lineHeight, kind = l.textAnim
  // cut each line into the units that move together
  const units = lines.flatMap((line, row) => {
    const parts = kind === 'none' || l.animBy === 'line' ? [line] : l.animBy === 'word' ? line.split(/(\s+)/) : [...line]
    let at = 0
    return parts.map((text) => {
      const start = at
      at += text.length
      return { text, row, x: -widths[row] / 2 + type.width(line.slice(0, start)), w: type.width(text), mid: start + text.length / 2 - line.length / 2 }
    }).filter((u) => u.text.trim())
  })
  const life = l.outPoint - l.inPoint
  // tabular figures: each digit sits in the middle of a slot of the same width
  const print = (text: string, x: number, y: number) => {
    if (!type.digit) return ctx.fillText(text, x, y)
    for (const char of text) {
      const w = type.width(char)
      ctx.fillText(char, x + (w - ctx.measureText(char).width) / 2, y)
      x += w
    }
  }
  const total = Math.max(0.05, Math.min(l.animDuration, l.animOut ? life / 2 : life))
  // the exit is the entrance played backwards from outPoint
  const t = l.animOut ? Math.min(time - l.inPoint, l.outPoint - time) : time - l.inPoint
  const n = units.length, span = n > 1 ? total * (kind === 'typewriter' ? 1 / n : 0.45) : total
  const base = ctx.filter, alpha = ctx.globalAlpha
  let cursor = { x: -(widths[0] ?? 0) / 2, row: 0 }
  // on a path every character gets its own place and angle
  const route = l.along, track = route && measureRoute(route)
  const anchor = track ? (l.pathOffset / 100) * track.length + (route.centred ? track.length / 2 : 0) : 0
  let tail: { s: number; row: number } = { s: anchor - (route?.centred ? (widths[0] ?? 0) / 2 : 0), row: 0 }
  // a character's frame on the path: its baseline centre, turned along the line
  const stand = (s: number, down: number) => {
    const p = track!.place(s)
    if (!p) return false
    ctx.translate(p.x, p.y)
    ctx.rotate(p.angle)
    ctx.translate(0, down)
    if (paintAt) {
      const cos = Math.cos(p.angle), sin = Math.sin(p.angle) // keeps a gradient fixed to the layer, not to each letter
      ctx.fillStyle = paintAt((x, y) => [(x - p.x) * cos + (y - p.y) * sin, (y - p.y) * cos - (x - p.x) * sin - down])
    }
    return true
  }
  ctx.save()
  ctx.scale(fit, 1)
  units.forEach((u, i) => {
    const delay = n > 1 ? (i * (total - span)) / (n - 1) : 0
    const p = kind === 'none' ? 1 : clamp((t - delay) / span), e = out(p), y = (u.row - (lines.length - 1) / 2) * step
    let dx = 0, dy = 0, sx = 1, sy = 1, a = 1, blur = 0, pivot = y
    if (kind === 'typewriter') a = t >= delay ? 1 : 0
    else if (p < 1) {
      a = e
      if (kind === 'fadeUp') dy = (1 - e) * size * 0.8
      else if (kind === 'fadeDown') dy = (e - 1) * size * 0.8
      else if (kind === 'slideLeft') dx = (1 - e) * size * 2
      else if (kind === 'slideRight') dx = (e - 1) * size * 2
      else if (kind === 'popScale') { sx = sy = p < 0.7 ? 1.12 * out(p / 0.7) : 1.12 - 0.12 * out((p - 0.7) / 0.3); a = clamp(p * 4) }
      else if (kind === 'blurReveal') { blur = 24 * (1 - e); dx = u.mid * 25 * (1 - e) }
      else if (kind === 'flipUp') { // Canvas 2D has no true perspective: foreshorten about the baseline and widen slightly
        const angle = ((1 - e) * 80 * Math.PI) / 180
        sy = Math.cos(angle); sx = 1 + Math.sin(angle) * 0.18; pivot = y + size * 0.4
      } else if (kind === 'wave') { dy = -Math.sin(p * Math.PI * 3) * (1 - p) * size * 0.5; a = clamp(p * 4) }
      else if (kind === 'glitch') {
        const r = noise(i, Math.floor(t * 30))
        a = p <= 0 ? 0 : r < p ? 1 : 0.15; dx = (r - 0.5) * size * 0.5 * (1 - p)
      } else if (kind === 'tracking') dx = u.mid * (-12 - l.letterSpacing) * (1 - e)
      else if (kind === 'slam') { sx = sy = 2.5 - 1.5 * e; a = clamp(p * 3) }
    }
    if (a <= 0) return
    cursor = { x: u.x + u.w, row: u.row }
    const cx = u.x + u.w / 2
    if (track) {
      const from = anchor + u.x + (route.centred ? 0 : widths[u.row] / 2)
      tail = { s: from + u.w, row: u.row }
      const chars = [...u.text], middle = kind === 'flipUp' ? 0 : -size * 0.35
      chars.forEach((char, j) => {
        if (!char.trim()) return
        const w = type.width(char)
        ctx.save()
        // sideways motion runs along the line, so letters slide round curves
        if (stand(from + type.width(chars.slice(0, j).join('')) + w / 2 + dx, u.row * step + dy)) {
          ctx.globalAlpha = alpha * a
          if (blur > 0.5 && !draft) ctx.filter = `${base === 'none' ? '' : base} blur(${blur * pixels}px)`
          ctx.translate(0, middle)
          ctx.scale(sx, sy)
          print(char, -w / 2, -middle)
        }
        ctx.restore()
      })
      return
    }
    ctx.save()
    ctx.globalAlpha = alpha * a
    if (blur > 0.5 && !draft) ctx.filter = `${base === 'none' ? '' : base} blur(${blur * pixels}px)`
    // moving around the unit's centre and drawing at its real position keeps gradients continuous
    ctx.translate(cx + dx, pivot + dy)
    ctx.scale(sx, sy)
    ctx.translate(-cx, -pivot)
    print(u.text, u.x, y)
    ctx.restore()
  })
  // solid while typing, blinking twice a second afterwards
  if (kind === 'typewriter' && l.cursor && (t < total || Math.floor(time * 2) % 2 === 0)) {
    if (!track) ctx.fillRect(cursor.x + size * 0.04, (cursor.row - (lines.length - 1) / 2) * step - size * 0.42, size * 0.06, size * 0.84)
    else {
      ctx.save()
      if (stand(tail.s + size * 0.07, tail.row * step)) ctx.fillRect(-size * 0.03, -size * 0.76, size * 0.06, size * 0.84)
      ctx.restore()
    }
  }
  ctx.restore()
}
