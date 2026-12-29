import { worldState } from './transform'
import { isActive, type Layer } from './store'

const easeOut = (p: number) => 1 - (1 - p) ** 3
const easeOutBack = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
const progress = (t: number, seconds: number) => Math.min(1, Math.max(0, t / seconds))

/** Clip to a shape centred on the layer and sized to its bounds. */
function clipMask(ctx: CanvasRenderingContext2D, mask: Layer['mask'], w: number, h: number) {
  if (mask === 'none') return
  ctx.beginPath()
  if (mask === 'circle') ctx.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2)
  else if (mask === 'rounded') ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.15)
  else for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.22 : 0.5
    ctx.lineTo(Math.cos(angle) * w * r, Math.sin(angle) * h * r)
  }
  ctx.clip()
}

const SHUTTER = 0.015 // seconds of movement that motion blur covers
const GHOSTS = 3

function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, time: number, scale: number, alpha = 1) {
  ctx.save()
  ctx.translate(l.x, l.y)
  ctx.rotate((l.rotation * Math.PI) / 180)
  ctx.scale(l.scale, l.scale)
  ctx.globalAlpha = l.opacity * alpha
  // text presets are computed from the time since inPoint, not from keyframes
  const age = time - l.inPoint
  const anim = l.type === 'text' ? l.textAnim : 'none'
  if (anim === 'fadeUp') {
    const p = easeOut(progress(age, 1))
    ctx.globalAlpha *= p
    ctx.translate(0, (1 - p) * 80)
  } else if (anim === 'popScale') {
    const k = Math.max(0.001, easeOutBack(progress(age, 0.6)))
    ctx.scale(k, k)
  }
  ctx.fillStyle = l.fill
  ctx.globalCompositeOperation = l.blend === 'normal' ? 'source-over' : l.blend
  if (l.blur > 0) ctx.filter = `blur(${l.blur * scale}px)`
  if (l.shadow) {
    ctx.shadowColor = l.shadowColor
    ctx.shadowBlur = l.shadowBlur * scale
    ctx.shadowOffsetX = l.shadowX * scale
    ctx.shadowOffsetY = l.shadowY * scale
  }
  clipMask(ctx, l.mask, l.width, l.height)
  if (l.type === 'rect') ctx.fillRect(-l.width / 2, -l.height / 2, l.width, l.height)
  else if (l.type === 'circle') {
    ctx.beginPath()
    ctx.ellipse(0, 0, l.width / 2, l.height / 2, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (l.type === 'image') {
    if (l.img) ctx.drawImage(l.img, -l.width / 2, -l.height / 2, l.width, l.height)
  } else {
    ctx.font = `600 ${l.fontSize}px Inter, system-ui, sans-serif`
    ctx.textAlign = 'left' // fixed left edge, so typing doesn't shift the line
    ctx.textBaseline = 'middle'
    const chars = [...l.text]
    const shown = anim === 'typewriter'
      ? chars.slice(0, Math.floor(chars.length * progress(age, Math.min(1.5, l.outPoint - l.inPoint)))).join('')
      : l.text
    const full = ctx.measureText(l.text).width
    const fit = Math.min(1, l.width / (full || 1))
    if (shown) ctx.fillText(shown, (-full * fit) / 2, 0, ctx.measureText(shown).width * fit)
  }
  ctx.restore()
}

/** Did the layer move, turn or resize since `b`, or is a moving text preset running? */
const isMoving = (a: Layer, b: Layer, time: number) =>
  Math.hypot(a.x - b.x, a.y - b.y) > 0.5 || Math.abs(a.rotation - b.rotation) > 0.1 || Math.abs(a.scale - b.scale) > 0.002
  || (a.type === 'text' && ((a.textAnim === 'fadeUp' && time - a.inPoint < 1) || (a.textAnim === 'popScale' && time - a.inPoint < 0.6)))

/** Pure drawing: output depends only on the arguments. */
export function renderCanvas(ctx: CanvasRenderingContext2D, layers: Layer[], currentTime: number, background?: string, scale = 1, motionBlur = false) {
  // layers are always positioned in 1920x1080; scale only changes the pixel resolution
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const W = ctx.canvas.width / scale, H = ctx.canvas.height / scale
  ctx.clearRect(0, 0, W, H)
  if (background) { // solid colour for export
    ctx.fillStyle = background
    ctx.fillRect(0, 0, W, H)
  } else { // editor checkerboard
    for (let y = 0; y < H; y += 40)
      for (let x = 0; x < W; x += 40) {
        ctx.fillStyle = (x + y) % 80 ? '#1b1b1b' : '#161616'
        ctx.fillRect(x, y, 40, 40)
      }
  }
  for (const layer of layers) {
    const l = worldState(layer, layers, currentTime)
    if (!isActive(l, currentTime)) continue
    const before = Math.max(l.inPoint, currentTime - SHUTTER)
    if (motionBlur && l.motionBlur && before < currentTime && isMoving(l, worldState(layer, layers, before), currentTime)) {
      for (let i = GHOSTS; i > 0; i--) { // oldest first, sharp layer drawn last
        const time = currentTime - (SHUTTER * i) / GHOSTS
        if (time >= l.inPoint) drawLayer(ctx, worldState(layer, layers, time), time, scale, 0.25)
      }
    }
    drawLayer(ctx, l, currentTime, scale)
  }
}
