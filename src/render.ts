import { applyEffects, releaseEffects } from './effects'
import { remapTime } from './speed'
import { eachCopy, pulse } from './motion'
import { drawText } from './textAnim'
import { follow, routeBox } from './textPath'
import { counting, measurer, withCount } from './counter'
import { nearestWeight } from './fonts'
import { getAnimatedLayerState } from './animate'
import { BLEED } from './backdrops'
import { activeCamera, applyLens, lensFor, type Lens } from './camera'
import { trace } from './path'
import { drawRibs, grainTile, meshFill, releaseMesh } from './mesh'
import { depthScale, is3D, projector } from './three'
import { wiggleOffset } from './wiggle'
import { worldState } from './transform'
import { rotate, toWorld } from './geometry'
import { isActive, type Layer } from './store'

const easeOut = (p: number) => 1 - (1 - p) ** 3
const easeOutBack = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
const progress = (t: number, seconds: number) => Math.min(1, Math.max(0, t / seconds))

/** Path for a shape centred on the layer and sized to its bounds. */
function maskPath(ctx: CanvasRenderingContext2D, l: Layer) {
  const { mask, width: w, height: h } = l
  ctx.beginPath()
  // the iris reaches past the corners at 100%, with room for a stroke
  if (mask === 'iris') ctx.arc(0, 0, (Math.hypot(w, h) / 2 + (l.stroke ? l.strokeWidth : 0)) * (l.maskScale / 100), 0, Math.PI * 2)
  else if (mask === 'circle') ctx.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2)
  else if (mask === 'rounded') ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.15)
  else for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.22 : 0.5
    ctx.lineTo(Math.cos(angle) * w * r, Math.sin(angle) * h * r)
  }
}

const FLOW_SPEED = 18 // degrees per second
const FLOW_PERIOD = 8 // seconds per colour drift cycle

/** Gradient across a w×h box; 0° runs left to right, turning clockwise. */
function gradientFill(ctx: CanvasRenderingContext2D, l: Layer, w: number, h: number, time: number,
  place: (x: number, y: number) => [number, number] = (x, y) => [x, y]) {
  // flow is a pure function of time, so the preview and the export match
  const a = ((l.gradientAngle + (l.flow ? time * FLOW_SPEED : 0)) * Math.PI) / 180, x = Math.cos(a), y = Math.sin(a)
  const half = (Math.abs(x) * w + Math.abs(y) * h) / 2
  const g = ctx.createLinearGradient(...place(-x * half, -y * half), ...place(x * half, y * half))
  const drift = l.flow ? Math.sin((time * Math.PI * 2) / FLOW_PERIOD) : 0
  if (l.stops.length > 1) {
    for (const s of l.stops) g.addColorStop(Math.min(1, Math.max(0, s.pos + drift * 0.08)), s.color)
    return g
  }
  g.addColorStop(l.flow ? 0.1 + 0.1 * drift : 0, l.fill)
  if (l.fillMid) g.addColorStop(0.5 + 0.25 * drift, l.fillMid)
  g.addColorStop(l.flow ? 0.9 + 0.1 * drift : 1, l.fill2)
  return g
}

// set from renderCanvas's argument on every call; only the editor preview ever turns it on
let draft = false
let perspective = 1000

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

/** Stroke of a rectangle, ellipse or path, dashed so only the trimmed part shows. */
function strokeShape(ctx: CanvasRenderingContext2D, l: Layer) {
  const span = trimSpan(l)
  if (span <= 0) return
  const w = l.width / 2, h = l.height / 2
  const line = l.type === 'path' ? trace(l.points.map((p) => ({ x: p.x * l.width, y: p.y * l.height, hx: (p.hx ?? 0) * l.width, hy: (p.hy ?? 0) * l.height })), l.smooth, l.closed) : null
  if (line && line.length < 2) return
  // ellipse circumference by Ramanujan's approximation (exact for circles)
  const length = line ? line.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) : 0), 0)
    : l.type === 'circle'
    ? Math.PI * (3 * (w + h) - Math.sqrt((3 * w + h) * (w + 3 * h)))
    : 2 * (l.width + l.height)
  ctx.beginPath()
  if (line) { ctx.lineJoin = 'round'; line.forEach((p) => ctx.lineTo(p.x, p.y)) }
  else if (l.type === 'circle') ctx.ellipse(0, 0, w, h, 0, -Math.PI / 2, Math.PI * 1.5) // starts at 12 o'clock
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

/** Film grain over the current path, in canvas pixels so it stays crisp at any scale or zoom. */
function addGrain(ctx: CanvasRenderingContext2D, amount: number) {
  ctx.save()
  ctx.clip()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha *= amount
  ctx.shadowColor = 'transparent'
  ctx.filter = 'none'
  ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
}

function castShadow(ctx: CanvasRenderingContext2D, l: Layer, pixels: number, tilt = 0) {
  const offset = rotate({ x: l.shadowX * pixels, y: l.shadowY * pixels }, -tilt)
  ctx.shadowColor = l.shadowColor
  ctx.shadowBlur = l.shadowBlur * pixels
  ctx.shadowOffsetX = offset.x
  ctx.shadowOffsetY = offset.y
}

const cameraMoved = (a: Lens | null, b: Lens | null) => !!a && !!b
  && (Math.hypot(a.panX - b.panX, a.panY - b.panY) > 0.5 || Math.abs(a.zoom - b.zoom) > 0.002 || Math.abs(a.tilt - b.tilt) > 0.1)

const SHUTTER = 0.015 // seconds of movement that motion blur covers
const GHOSTS = 3

function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, time: number, scale: number, alpha = 1, op?: GlobalCompositeOperation, camera: Lens | null = null) {
  const matte = op === 'destination-in' || op === 'destination-out'
  const width = ctx.canvas.width / scale, height = ctx.canvas.height / scale
  if (matte && l.type === 'text') {
    const whole = new OffscreenCanvas(ctx.canvas.width, ctx.canvas.height), w = whole.getContext('2d') as unknown as CanvasRenderingContext2D
    w.setTransform(ctx.getTransform())
    drawLayer(w, l, time, scale, alpha, undefined, camera)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = op!
    ctx.drawImage(whole, 0, 0)
    ctx.restore()
    return
  }
  const view = camera && lensFor(camera, l, perspective)
  const zoom = view?.zoom ?? 1
  if (is3D(l)) {
    if (l.rotateX || l.rotateY) return drawTilted(ctx, l, time, scale, alpha, op, view)
    // depth alone needs no warping, just a move and a resize
    const f = depthScale(perspective, l.z)
    if (!f) return
    l = { ...l, x: width / 2 + (l.x - width / 2) * f, y: height / 2 + (l.y - height / 2) * f, scale: l.scale * f }
  }
  ctx.save()
  if (view) applyLens(ctx, view, width, height)
  ctx.translate(l.x, l.y)
  ctx.rotate((l.rotation * Math.PI) / 180)
  ctx.scale(l.scale, l.scale)
  ctx.globalAlpha = l.opacity * alpha
  // a backdrop spreads its colours over the visible frame, not over the bleed around it
  const span = l.backdrop ? BLEED : 1
  ctx.fillStyle = l.fillType === 'gradient' ? gradientFill(ctx, l, l.width / span, l.height / span, time) : l.fill
  ctx.globalCompositeOperation = op ?? (l.blend === 'normal' ? 'source-over' : l.blend)
  // blur and shadows are measured in canvas pixels, so they follow the zoom by hand
  const filter = filterFor(l, scale * zoom)
  if (filter) ctx.filter = filter // left untouched otherwise; restore() resets it
  if (l.shadow && !matte && !draft) castShadow(ctx, l, scale * zoom, view?.tilt)
  if (l.mask !== 'none') {
    maskPath(ctx, l)
    // an alpha matte must also erase everything outside its own mask, which clip() would protect
    if (op === 'destination-in') ctx.fill()
    else ctx.clip()
  }
  const fill = !l.stroke || l.strokeFill
  if (l.type === 'path') {
    const filled = l.closed && l.strokeFill
    if (filled) {
      ctx.beginPath()
      trace(l.points.map((p) => ({ x: p.x * l.width, y: p.y * l.height, hx: (p.hx ?? 0) * l.width, hy: (p.hy ?? 0) * l.height })), l.smooth, true).forEach((p) => ctx.lineTo(p.x, p.y))
      ctx.fill()
    }
    // a second draw would intersect an alpha matte
    if (!(op === 'destination-in' && filled)) strokeShape(ctx, l)
  }
  else if (isShape(l)) {
    // under a camera the backdrop is painted far past its box, so no move can reveal an edge
    const grow = view && l.backdrop && l.mask === 'none' ? 40 : 1
    const outline = () => {
      ctx.beginPath()
      if (l.type === 'rect') ctx.rect((-l.width * grow) / 2, (-l.height * grow) / 2, l.width * grow, l.height * grow)
      else ctx.ellipse(0, 0, l.width / 2, l.height / 2, 0, 0, Math.PI * 2)
    }
    if (fill) {
      if (l.fillType === 'mesh') {
        const { pattern, half } = meshFill(ctx, l, l.width / span, l.height / span, time)
        if (grow > 1 && l.type === 'rect') { // plain base colour around the texture
          outline()
          ctx.rect(-half, -half, half * 2, half * 2)
          ctx.fillStyle = l.baseColor
          ctx.fill('evenodd')
          ctx.fillStyle = pattern
          ctx.fillRect(-half, -half, half * 2, half * 2)
        } else {
          ctx.fillStyle = pattern
          outline()
          ctx.fill()
        }
      } else {
        outline()
        ctx.fill()
      }
      if (l.fillType === 'mesh' && l.ribs > 0 && !matte) {
        const { pattern, half } = meshFill(ctx, l, l.width / span, l.height / span, time)
        outline()
        drawRibs(ctx, pattern, half, l.ribs, l.height / span, grow > 1 ? half : l.height / 2)
      }
      if (l.grain > 0 && !draft && !matte) {
        outline()
        addGrain(ctx, l.grain / 100)
      }
    }
    // a second draw would intersect an alpha matte, so a filled matte uses its fill alone
    if (l.stroke && !(op === 'destination-in' && fill)) strokeShape(ctx, l)
  } else if (l.type === 'group') {
    if (groupCanvas) ctx.drawImage(groupCanvas, -l.width / 2, -l.height / 2, l.width, l.height)
  } else if (l.type === 'image') {
    if (l.img) ctx.drawImage(l.img, -l.width / 2, -l.height / 2, l.width, l.height)
  } else {
    ctx.font = `${nearestWeight(l.fontFamily, l.fontWeight)} ${l.fontSize}px "${l.fontFamily}", system-ui, sans-serif`
    ctx.letterSpacing = `${l.letterSpacing}px`
    ctx.textAlign = 'left' // fixed left edge, so typing doesn't shift the line
    ctx.textBaseline = l.along ? 'alphabetic' : 'middle' // on a path the letters stand on the line
    const type = measurer(ctx, counting(l) && l.counter!.tabularNums)
    const widths = l.text.split('\n').map(type.width)
    const full = Math.max(...widths), fit = l.along || counting(l) ? 1 : Math.min(1, l.width / (full || 1))
    const box = l.along && routeBox(l.along, l.fontSize / 2)
    if (l.fillType === 'gradient' && !box) ctx.fillStyle = gradientFill(ctx, l, full, l.fontSize * (1 + (widths.length - 1) * l.lineHeight), time)
    drawText(ctx, l, time, scale * zoom, widths, type, fit, draft, box && l.fillType === 'gradient'
      ? (local) => gradientFill(ctx, l, box.width, box.height, time, (x, y) => local(x + box.x, y + box.y)) : undefined)
  }
  ctx.restore()
}

// a tilted layer is drawn flat into `flat`, then bent onto `warped` as a mesh of small triangles
let flat: OffscreenCanvas | null = null
let warped: OffscreenCanvas | null = null
function sized(canvas: OffscreenCanvas | null, width: number, height: number) {
  canvas ??= new OffscreenCanvas(width, height)
  // assigning a size also clears, so only clear by hand when it stays the same
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
  const c = canvas.getContext('2d') as unknown as CanvasRenderingContext2D
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, width, height)
  return [canvas, c] as const
}

function drawTilted(ctx: CanvasRenderingContext2D, l: Layer, time: number, scale: number, alpha: number, op: GlobalCompositeOperation | undefined, view: Lens | null) {
  const zoom = view?.zoom ?? 1
  // half size of the flat picture, with room for strokes, blur and text presets
  const pad = (l.stroke ? l.strokeWidth : 0) + l.blur * 3 + (l.type === 'text' && l.textAnim === 'fadeUp' ? 80 : 0) + 4
  const route = l.along && routeBox(l.along, l.fontSize * (1.4 + (l.text.split('\n').length - 1) * l.lineHeight))
  const halfW = route ? route.reachX + pad : (l.width / 2) * 1.15 + pad
  const halfH = route ? route.reachY + pad : (Math.max(l.height, l.type === 'text' ? l.fontSize * (1.4 + (l.text.split('\n').length - 1) * l.lineHeight) : 0) / 2) * 1.15 + pad
  const res = Math.min(l.scale * scale * zoom, 1024 / Math.max(halfW, halfH)) // capped to save memory
  if (res <= 0) return
  const tw = Math.ceil(halfW * 2 * res), th = Math.ceil(halfH * 2 * res)
  const [picture, p] = sized(flat, tw, th)
  flat = picture
  drawLayer(p, { ...l, threeD: false, x: tw / 2, y: th / 2, rotation: 0, scale: res, opacity: 1, blend: 'normal', shadow: false }, time, scale)

  const [target, t] = sized(warped, ctx.canvas.width, ctx.canvas.height)
  warped = target
  const to = projector(l, ctx.canvas.width / scale, ctx.canvas.height / scale, perspective)
  t.setTransform(scale, 0, 0, scale, 0, 0)
  if (view) applyLens(t, view, ctx.canvas.width / scale, ctx.canvas.height / scale)
  const seam = 0.8 / (scale * zoom)
  const cols = l.rotateY ? 14 : 4, rows = l.rotateX ? 14 : 4
  const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => {
    const sx = (i / cols) * tw, sy = (j / rows) * th
    const d = to((sx - tw / 2) / res, (sy - th / 2) / res)
    return { sx, sy, x: d.x, y: d.y, ok: d.f > 0 }
  }))
  type V = (typeof grid)[number][number]
  const triangle = (a: V, b: V, c: V) => {
    if (!a.ok || !b.ok || !c.ok) return // behind the camera
    const ux = b.sx - a.sx, uy = b.sy - a.sy, vx = c.sx - a.sx, vy = c.sy - a.sy
    const det = ux * vy - vx * uy
    const m11 = ((b.x - a.x) * vy - (c.x - a.x) * uy) / det, m21 = ((c.x - a.x) * ux - (b.x - a.x) * vx) / det
    const m12 = ((b.y - a.y) * vy - (c.y - a.y) * uy) / det, m22 = ((c.y - a.y) * ux - (b.y - a.y) * vx) / det
    const mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3
    t.save()
    t.beginPath()
    for (const q of [a, b, c]) { // grown by under a pixel to hide the seams
      const d = Math.hypot(q.x - mx, q.y - my) || 1
      t.lineTo(q.x + ((q.x - mx) / d) * seam, q.y + ((q.y - my) / d) * seam)
    }
    t.clip()
    t.transform(m11, m12, m21, m22, a.x - m11 * a.sx - m21 * a.sy, a.y - m12 * a.sx - m22 * a.sy)
    t.drawImage(picture, 0, 0)
    t.restore()
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i]
      triangle(a, b, c)
      triangle(a, c, d)
    }

  // opacity, blend, shadow and mattes apply once to the finished shape, so seams never double up
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = l.opacity * alpha
  ctx.globalCompositeOperation = op ?? (l.blend === 'normal' ? 'source-over' : l.blend)
  if (l.shadow && !draft && op !== 'destination-in' && op !== 'destination-out') {
    castShadow(ctx, l, scale * zoom, view?.tilt)
  }
  ctx.drawImage(target, 0, 0)
  ctx.restore()
}

/** Did the layer move, turn or resize since `b`, or is a moving text preset running? */
const isMoving = (a: Layer, b: Layer, time: number) =>
  Math.hypot(a.x - b.x, a.y - b.y) > 0.5 || Math.abs(a.rotation - b.rotation) > 0.1 || Math.abs(a.scale - b.scale) > 0.002
  || Math.abs(a.pathOffset - b.pathOffset) > 0.05 || Math.abs(a.pathRadius - b.pathRadius) > 0.5
  || (a.threeD && (Math.abs(a.rotateX - b.rotateX) > 0.1 || Math.abs(a.rotateY - b.rotateY) > 0.1 || Math.abs(a.z - b.z) > 0.5))
  || (a.type === 'text' && ((a.textAnim === 'fadeUp' && time - a.inPoint < 1) || (a.textAnim === 'popScale' && time - a.inPoint < 0.6)))

/** A layer at currentTime, with its motion-blur ghosts underneath. */
let frame = { width: 0, height: 0, final: false }
let groupCanvas: OffscreenCanvas | null = null
let nested: [OffscreenCanvas | null, OffscreenCanvas | null] = [null, null]

/** Composite a group's children onto the one group canvas, ready to be drawn like an image. */
function compose(l: Layer, time: number, scale: number) {
  const outer = { ...frame }, held: typeof nested = [scratch, isolated]
  ;[scratch, isolated] = nested // the outer passes may be mid-way through their own buffers
  groupCanvas ??= new OffscreenCanvas(outer.width, outer.height)
  if (groupCanvas.width !== outer.width || groupCanvas.height !== outer.height) Object.assign(groupCanvas, { width: outer.width, height: outer.height })
  renderCanvas(groupCanvas.getContext('2d') as unknown as CanvasRenderingContext2D, l.children ?? [], remapTime(l, time), '', scale, false, draft, perspective, outer.final)
  nested = [scratch, isolated]
  ;[scratch, isolated] = held
  frame = outer
}

function paint(ctx: CanvasRenderingContext2D, layer: Layer, layers: Layer[], currentTime: number, scale: number, motionBlur: boolean, op?: GlobalCompositeOperation) {
  const posed = (time: number) => pulse(follow(withCount(worldState(layer, layers, time)), layers, time), time)
  const l = posed(currentTime)
  const before = Math.max(l.inPoint, currentTime - SHUTTER)
  const camera = activeCamera(layers, currentTime)
  if (l.type === 'group') compose(l, currentTime, scale)
  if (motionBlur && l.motionBlur && before < currentTime
    && (isMoving(l, worldState(layer, layers, before), currentTime) || cameraMoved(camera, activeCamera(layers, before)))) {
    for (let i = GHOSTS; i > 0; i--) { // oldest first, sharp layer drawn last
      const time = currentTime - (SHUTTER * i) / GHOSTS
      if (time >= l.inPoint) eachCopy(posed(time), (c) => drawLayer(ctx, c, time, scale, 0.25, op, activeCamera(layers, time)))
    }
  }
  eachCopy(l, (c) => drawLayer(ctx, c, currentTime, scale, 1, op, camera))
}

// one scratch canvas shared by track mattes and adjustment layers
let scratch: OffscreenCanvas | null = null
export function releaseScratch() {
  releaseMesh()
  releaseEffects()
  for (const c of [groupCanvas, ...nested]) if (c) c.width = c.height = 0
  groupCanvas = null
  nested = [null, null]
  if (isolated) isolated.width = isolated.height = 0
  isolated = null
  if (scratch) scratch.width = scratch.height = 0
  scratch = null
  for (const c of [flat, warped]) if (c) c.width = c.height = 0
  flat = warped = null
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

const hasEffects = (l: Layer) => l.effects.some((e) => e.on)
let isolated: OffscreenCanvas | null = null // holds one layer (or the frame) while its effects run

function isolate({ width, height }: { width: number; height: number }) {
  isolated ??= new OffscreenCanvas(width, height)
  if (isolated.width !== width || isolated.height !== height) Object.assign(isolated, { width, height })
  const b = isolated.getContext('2d') as unknown as CanvasRenderingContext2D
  b.setTransform(1, 0, 0, 1, 0, 0)
  b.clearRect(0, 0, width, height)
  return b
}

const hasAdjustment = (l: Layer) => hasEffects(l) || filterFor(l, 1) !== '' || (l.shadow && !draft) || l.blend !== 'normal' || l.wiggle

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
  if (l.type === 'path') return l.points.length > 1 && trimSpan(l) > 0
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
  const matte = follow(withCount(worldState(source, layers, time)), layers, time)
  if (matte.type === 'group') compose(matte, time, scale)
  if (hasPixels(matte, time)) drawLayer(buffer, matte, time, scale, 1, layer.matte === 'alpha' ? 'destination-in' : 'destination-out', activeCamera(layers, time))
  else if (layer.matte === 'alpha') return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = layer.blend === 'normal' ? 'source-over' : layer.blend
  ctx.drawImage(scratch!, 0, 0)
  ctx.restore()
}

/** Pure drawing: output depends only on the arguments. */
export function renderCanvas(ctx: CanvasRenderingContext2D, layers: Layer[], currentTime: number, background?: string, scale = 1, motionBlur = false, fastDraft = false, cameraDistance = 1000, final = false) {
  draft = fastDraft
  perspective = cameraDistance
  // layers are always positioned in 1920x1080; scale only changes the pixel resolution
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const W = ctx.canvas.width / scale, H = ctx.canvas.height / scale
  frame = { width: ctx.canvas.width, height: ctx.canvas.height, final }
  ctx.clearRect(0, 0, W, H)
  const paintBackground = () => {
    if (background) { // solid colour for export
      ctx.fillStyle = background
      ctx.fillRect(0, 0, W, H)
    } else if (background !== '') { // editor checkerboard; '' stays transparent for groups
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
  // cameras are not drawn, and must not break the "matte is the layer above" pairing
  const drawn = layers.filter((l) => l.type !== 'camera')
  drawn.forEach((layer, i) => {
    // a layer serving as a matte for the one below is not drawn by itself
    const below = drawn[i - 1]
    if (layer.type !== 'adjustment' && below && below.type !== 'adjustment' && below.matte !== 'none') return
    if (!isActive(layer, currentTime)) return
    if (layer.type === 'adjustment') {
      const l = getAnimatedLayerState(layer, currentTime, layers.indexOf(layer))
      if (hasAdjustment(l)) adjust(ctx, l, currentTime, scale)
      if (hasEffects(l)) {
        const b = isolate(ctx.canvas), { width: cw, height: ch } = ctx.canvas
        b.drawImage(ctx.canvas, 0, 0)
        applyEffects(b, l.effects, currentTime, scale, { x: cw / 2, y: ch / 2, w: cw, h: ch }, fastDraft, final)
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        if (l.opacity >= 1) ctx.clearRect(0, 0, cw, ch)
        ctx.globalAlpha = l.opacity
        ctx.drawImage(isolated!, 0, 0)
        ctx.restore()
      }
      return
    }
    const source = layer.matte !== 'none' && drawn[i + 1]?.type !== 'adjustment' ? drawn[i + 1] : undefined
    const fx = hasEffects(layer), target = fx ? isolate(ctx.canvas) : ctx
    if (fx) target.setTransform(scale, 0, 0, scale, 0, 0)
    if (source) paintMatted(target, layer, source, layers, currentTime, scale, motionBlur)
    else paint(target, layer, layers, currentTime, scale, motionBlur, fx ? 'source-over' : undefined)
    if (!fx) return
    const at = follow(worldState(layer, layers, currentTime), layers, currentTime), size = at.scale * scale
    // effects work on the area the words cover, which on a path is not the layer's own box
    const area = at.along ? routeBox(at.along, at.fontSize) : { x: 0, y: 0, width: at.width, height: at.height }
    const centre = toWorld(at, area.x, area.y)
    applyEffects(target, layer.effects, currentTime, scale, { x: centre.x * scale, y: centre.y * scale, w: area.width * size, h: area.height * size }, fastDraft, final)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = layer.blend === 'normal' ? 'source-over' : layer.blend
    ctx.drawImage(isolated!, 0, 0)
    ctx.restore()
  })
  if (deferred) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.globalCompositeOperation = 'destination-over'
    // camera shake shifts the finished frame; the oversized backdrop fills the strip it uncovers
    const base = drawn[0]
    if (base?.backdrop && base.matte === 'none' && isActive(base, currentTime))
      paint(ctx, base, layers, currentTime, scale, false, 'destination-over')
    ctx.globalCompositeOperation = 'destination-over'
    paintBackground()
    ctx.globalCompositeOperation = 'source-over'
  }
}
