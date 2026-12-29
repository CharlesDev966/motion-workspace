import { getAnimatedLayerState } from './animate'
import { wiggleOffset } from './wiggle'
import { worldState } from './transform'
import { isActive, type Layer } from './store'

const easeOut = (p: number) => 1 - (1 - p) ** 3
const easeOutBack = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
const progress = (t: number, seconds: number) => Math.min(1, Math.max(0, t / seconds))

/** Path for a shape centred on the layer and sized to its bounds. */
function maskPath(ctx: CanvasRenderingContext2D, mask: Layer['mask'], w: number, h: number) {
  ctx.beginPath()
  if (mask === 'circle') ctx.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2)
  else if (mask === 'rounded') ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.15)
  else for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.22 : 0.5
    ctx.lineTo(Math.cos(angle) * w * r, Math.sin(angle) * h * r)
  }
}

/** Gradient across a w×h box; 0° runs left to right, turning clockwise. */
function gradientFill(ctx: CanvasRenderingContext2D, l: Layer, w: number, h: number) {
  const a = (l.gradientAngle * Math.PI) / 180, x = Math.cos(a), y = Math.sin(a)
  const half = (Math.abs(x) * w + Math.abs(y) * h) / 2
  const g = ctx.createLinearGradient(-x * half, -y * half, x * half, y * half)
  g.addColorStop(0, l.fill)
  g.addColorStop(1, l.fill2)
  return g
}

// set from renderCanvas's argument on every call; only the editor preview ever turns it on
let draft = false

/** Canvas filter for blur and colour grading; default values are left out so they cost nothing. */
function filterFor(l: Layer, scale: number) {
  const parts = [
    !draft && l.blur > 0 && `blur(${l.blur * scale}px)`,
    l.brightness !== 100 && `brightness(${l.brightness}%)`,
    l.contrast !== 100 && `contrast(${l.contrast}%)`,
    l.saturation !== 100 && `saturate(${l.saturation}%)`,
    l.hue % 360 !== 0 && `hue-rotate(${l.hue}deg)`,
  ].filter(Boolean)
  return parts.join(' ') // empty when everything is at its default
}

const isShape = (l: Layer) => l.type === 'rect' || l.type === 'circle'
const trimSpan = (l: Layer) => Math.abs(l.trimEnd - l.trimStart) / 100

/** Outline of a rectangle or ellipse, dashed so only the trimmed part shows. */
function strokeShape(ctx: CanvasRenderingContext2D, l: Layer) {
  const span = trimSpan(l)
  if (span <= 0) return
  const w = l.width / 2, h = l.height / 2
  // ellipse circumference by Ramanujan's approximation (exact for circles)
  const length = l.type === 'circle'
    ? Math.PI * (3 * (w + h) - Math.sqrt((3 * w + h) * (w + 3 * h)))
    : 2 * (l.width + l.height)
  ctx.beginPath()
  if (l.type === 'circle') ctx.ellipse(0, 0, w, h, 0, -Math.PI / 2, Math.PI * 1.5) // starts at 12 o'clock
  else ctx.rect(-w, -h, l.width, l.height) // starts top left, clockwise
  if (span < 1) {
    ctx.setLineDash([span * length, (1 - span) * length])
    ctx.lineDashOffset = -(Math.min(l.trimStart, l.trimEnd) / 100 + l.trimOffset / 360) * length
  }
  ctx.strokeStyle = l.strokeColor
  ctx.lineWidth = l.strokeWidth
  ctx.lineCap = l.lineCap
  ctx.stroke()
}

const SHUTTER = 0.015 // seconds of movement that motion blur covers
const GHOSTS = 3

function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, time: number, scale: number, alpha = 1, op?: GlobalCompositeOperation) {
  const matte = op === 'destination-in' || op === 'destination-out'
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
  ctx.fillStyle = l.fillType === 'gradient' ? gradientFill(ctx, l, l.width, l.height) : l.fill
  ctx.globalCompositeOperation = op ?? (l.blend === 'normal' ? 'source-over' : l.blend)
  const filter = filterFor(l, scale)
  if (filter) ctx.filter = filter // left untouched otherwise; restore() resets it
  if (l.shadow && !matte && !draft) {
    ctx.shadowColor = l.shadowColor
    ctx.shadowBlur = l.shadowBlur * scale
    ctx.shadowOffsetX = l.shadowX * scale
    ctx.shadowOffsetY = l.shadowY * scale
  }
  if (l.mask !== 'none') {
    maskPath(ctx, l.mask, l.width, l.height)
    // an alpha matte must also erase everything outside its own mask, which clip() would protect
    if (op === 'destination-in') ctx.fill()
    else ctx.clip()
  }
  const fill = !l.stroke || l.strokeFill
  if (isShape(l)) {
    if (fill && l.type === 'rect') ctx.fillRect(-l.width / 2, -l.height / 2, l.width, l.height)
    else if (fill) {
      ctx.beginPath()
      ctx.ellipse(0, 0, l.width / 2, l.height / 2, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // a second draw would intersect an alpha matte, so a filled matte uses its fill alone
    if (l.stroke && !(op === 'destination-in' && fill)) strokeShape(ctx, l)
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
    if (l.fillType === 'gradient') ctx.fillStyle = gradientFill(ctx, l, full * fit, l.fontSize)
    if (shown) ctx.fillText(shown, (-full * fit) / 2, 0, ctx.measureText(shown).width * fit)
  }
  ctx.restore()
}

/** Did the layer move, turn or resize since `b`, or is a moving text preset running? */
const isMoving = (a: Layer, b: Layer, time: number) =>
  Math.hypot(a.x - b.x, a.y - b.y) > 0.5 || Math.abs(a.rotation - b.rotation) > 0.1 || Math.abs(a.scale - b.scale) > 0.002
  || (a.type === 'text' && ((a.textAnim === 'fadeUp' && time - a.inPoint < 1) || (a.textAnim === 'popScale' && time - a.inPoint < 0.6)))

/** A layer at currentTime, with its motion-blur ghosts underneath. */
function paint(ctx: CanvasRenderingContext2D, layer: Layer, layers: Layer[], currentTime: number, scale: number, motionBlur: boolean, op?: GlobalCompositeOperation) {
  const l = worldState(layer, layers, currentTime)
  const before = Math.max(l.inPoint, currentTime - SHUTTER)
  if (motionBlur && l.motionBlur && before < currentTime && isMoving(l, worldState(layer, layers, before), currentTime)) {
    for (let i = GHOSTS; i > 0; i--) { // oldest first, sharp layer drawn last
      const time = currentTime - (SHUTTER * i) / GHOSTS
      if (time >= l.inPoint) drawLayer(ctx, worldState(layer, layers, time), time, scale, 0.25, op)
    }
  }
  drawLayer(ctx, l, currentTime, scale, 1, op)
}

// one scratch canvas shared by track mattes and adjustment layers
let scratch: OffscreenCanvas | null = null
export function releaseScratch() {
  if (scratch) scratch.width = scratch.height = 0
  scratch = null
}

/** The shared scratch canvas, sized like the target and cleared. */
function getScratch({ width, height }: { width: number; height: number }) {
  scratch ??= new OffscreenCanvas(width, height)
  if (scratch.width !== width || scratch.height !== height) Object.assign(scratch, { width, height })
  const buffer = scratch.getContext('2d') as unknown as CanvasRenderingContext2D
  buffer.setTransform(1, 0, 0, 1, 0, 0)
  buffer.clearRect(0, 0, width, height)
  return buffer
}

const hasAdjustment = (l: Layer) => filterFor(l, 1) !== '' || (l.shadow && !draft) || l.blend !== 'normal' || l.wiggle

/** Re-draw everything composited so far through the adjustment layer's effects. */
function adjust(ctx: CanvasRenderingContext2D, l: Layer, time: number, scale: number) {
  getScratch(ctx.canvas).drawImage(ctx.canvas, 0, 0)
  const shake = wiggleOffset(l, time) // on an adjustment layer, wiggle is a camera shake
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // at full strength in normal mode the result replaces the original, otherwise it goes on top
  if (l.blend === 'normal' && l.opacity >= 1) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.globalAlpha = l.opacity
  ctx.globalCompositeOperation = l.blend === 'normal' ? 'source-over' : l.blend
  const filter = filterFor(l, scale)
  if (filter) ctx.filter = filter // left untouched otherwise; restore() resets it
  if (l.shadow && !draft) {
    ctx.shadowColor = l.shadowColor
    ctx.shadowBlur = l.shadowBlur * scale
    ctx.shadowOffsetX = l.shadowX * scale
    ctx.shadowOffsetY = l.shadowY * scale
  }
  ctx.drawImage(scratch!, shake.x * scale, shake.y * scale)
  ctx.restore()
}

/** Would this matte put any pixels down? Canvas composite modes do nothing for an empty draw. */
function hasPixels(l: Layer, time: number) {
  const age = time - l.inPoint
  if (!isActive({ ...l, visible: true }, time) || l.opacity <= 0) return false
  if (l.type === 'image') return !!l.img
  if (isShape(l)) return !l.stroke || l.strokeFill || trimSpan(l) > 0
  if (l.type !== 'text') return true
  if ((l.textAnim === 'fadeUp' || l.textAnim === 'popScale') && age <= 0) return false
  const chars = [...l.text].length
  return chars > 0 && (l.textAnim !== 'typewriter' || Math.floor(chars * progress(age, Math.min(1.5, l.outPoint - l.inPoint))) > 0)
}

function paintMatted(ctx: CanvasRenderingContext2D, layer: Layer, source: Layer, layers: Layer[], time: number, scale: number, motionBlur: boolean) {
  const buffer = getScratch(ctx.canvas)
  buffer.setTransform(scale, 0, 0, scale, 0, 0)
  paint(buffer, layer, layers, time, scale, motionBlur, 'source-over')
  // the content is already down, so the matte cuts it with the destination-* form of source-in/out
  const matte = worldState(source, layers, time)
  if (hasPixels(matte, time)) drawLayer(buffer, matte, time, scale, 1, layer.matte === 'alpha' ? 'destination-in' : 'destination-out')
  else if (layer.matte === 'alpha') return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = layer.blend === 'normal' ? 'source-over' : layer.blend
  ctx.drawImage(scratch!, 0, 0)
  ctx.restore()
}

/** Pure drawing: output depends only on the arguments. */
export function renderCanvas(ctx: CanvasRenderingContext2D, layers: Layer[], currentTime: number, background?: string, scale = 1, motionBlur = false, fastDraft = false) {
  draft = fastDraft
  // layers are always positioned in 1920x1080; scale only changes the pixel resolution
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const W = ctx.canvas.width / scale, H = ctx.canvas.height / scale
  ctx.clearRect(0, 0, W, H)
  const paintBackground = () => {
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
  }
  // effects such as glow need transparency around the layers, so the background then goes in last
  const deferred = layers.some((l) => l.type === 'adjustment' && isActive(l, currentTime) && hasAdjustment(l))
  if (!deferred) paintBackground()
  layers.forEach((layer, i) => {
    // a layer serving as a matte for the one below is not drawn by itself
    const below = layers[i - 1]
    if (layer.type !== 'adjustment' && below && below.type !== 'adjustment' && below.matte !== 'none') return
    if (!isActive(layer, currentTime)) return
    if (layer.type === 'adjustment') {
      const l = getAnimatedLayerState(layer, currentTime)
      if (hasAdjustment(l)) adjust(ctx, l, currentTime, scale)
      return
    }
    const source = layer.matte !== 'none' && layers[i + 1]?.type !== 'adjustment' ? layers[i + 1] : undefined
    if (source) paintMatted(ctx, layer, source, layers, currentTime, scale, motionBlur)
    else paint(ctx, layer, layers, currentTime, scale, motionBlur)
  })
  if (deferred) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.globalCompositeOperation = 'destination-over'
    paintBackground()
    ctx.globalCompositeOperation = 'source-over'
  }
}
