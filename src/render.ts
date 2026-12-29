import { getAnimatedLayerState } from './animate'
import { COMP, isActive, type Layer } from './store'

/** Pure drawing: output depends only on the arguments. */
export function renderCanvas(ctx: CanvasRenderingContext2D, layers: Layer[], currentTime: number, background?: string) {
  const { width: W, height: H } = COMP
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
    const l = getAnimatedLayerState(layer, currentTime)
    if (!isActive(l, currentTime)) continue
    ctx.save()
    ctx.translate(l.x, l.y)
    ctx.rotate((l.rotation * Math.PI) / 180)
    ctx.scale(l.scale, l.scale)
    ctx.globalAlpha = l.opacity
    ctx.fillStyle = l.fill
    ctx.globalCompositeOperation = l.blend === 'normal' ? 'source-over' : l.blend
    if (l.blur > 0) ctx.filter = `blur(${l.blur}px)`
    if (l.shadow) {
      ctx.shadowColor = l.shadowColor
      ctx.shadowBlur = l.shadowBlur
      ctx.shadowOffsetX = l.shadowX
      ctx.shadowOffsetY = l.shadowY
    }
    if (l.type === 'rect') ctx.fillRect(-l.width / 2, -l.height / 2, l.width, l.height)
    else if (l.type === 'circle') {
      ctx.beginPath()
      ctx.ellipse(0, 0, l.width / 2, l.height / 2, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.font = `600 ${l.fontSize}px Inter, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(l.text, 0, 0)
    }
    ctx.restore()
  }
}
