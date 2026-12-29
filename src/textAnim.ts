import type { Layer } from './store'

export const TEXT_ANIMS = [['none', 'None'], ['typewriter', 'Typewriter'], ['fadeUp', 'Fade Up'], ['fadeDown', 'Fade Down'], ['slideLeft', 'Slide Left'],
  ['slideRight', 'Slide Right'], ['popScale', 'Pop Scale'], ['blurReveal', 'Blur Reveal'], ['flipUp', '3D Flip Up'], ['wave', 'Wave Bounce'],
  ['glitch', 'Glitch Flicker'], ['tracking', 'Tracking Expand'], ['slam', 'Drop Slam']] as const
export type TextAnim = (typeof TEXT_ANIMS)[number][0]
export type AnimBy = 'character' | 'word' | 'line'

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const out = (p: number) => 1 - (1 - p) ** 3
const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }

/** Draw a text layer's glyphs around (0, 0). A pure function of time, so preview and export match. `pixels` is canvas pixels per layer unit. */
export function drawText(ctx: CanvasRenderingContext2D, l: Layer, time: number, pixels: number, widths: number[], fit: number, draft: boolean) {
  const lines = l.text.split('\n'), size = l.fontSize, step = size * l.lineHeight, kind = l.textAnim
  // cut each line into the units that move together
  const units = lines.flatMap((line, row) => {
    const parts = kind === 'none' || l.animBy === 'line' ? [line] : l.animBy === 'word' ? line.split(/(\s+)/) : [...line]
    let at = 0
    return parts.map((text) => {
      const start = at
      at += text.length
      return { text, row, x: -widths[row] / 2 + ctx.measureText(line.slice(0, start)).width, w: ctx.measureText(text).width, mid: start + text.length / 2 - line.length / 2 }
    }).filter((u) => u.text.trim())
  })
  const life = l.outPoint - l.inPoint
  const total = Math.max(0.05, Math.min(l.animDuration, l.animOut ? life / 2 : life))
  // the exit is the entrance played backwards from outPoint
  const t = l.animOut ? Math.min(time - l.inPoint, l.outPoint - time) : time - l.inPoint
  const n = units.length, span = n > 1 ? total * (kind === 'typewriter' ? 1 / n : 0.45) : total
  const base = ctx.filter, alpha = ctx.globalAlpha
  let cursor = { x: -(widths[0] ?? 0) / 2, row: 0 }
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
    ctx.save()
    ctx.globalAlpha = alpha * a
    if (blur > 0.5 && !draft) ctx.filter = `${base === 'none' ? '' : base} blur(${blur * pixels}px)`
    // moving around the unit's centre and drawing at its real position keeps gradients continuous
    ctx.translate(cx + dx, pivot + dy)
    ctx.scale(sx, sy)
    ctx.translate(-cx, -pivot)
    ctx.fillText(u.text, u.x, y)
    ctx.restore()
  })
  // solid while typing, blinking twice a second afterwards
  if (kind === 'typewriter' && l.cursor && (t < total || Math.floor(time * 2) % 2 === 0))
    ctx.fillRect(cursor.x + size * 0.04, (cursor.row - (lines.length - 1) / 2) * step - size * 0.42, size * 0.06, size * 0.84)
  ctx.restore()
}
