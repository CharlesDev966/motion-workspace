import { isDescendant } from './transform'
import { PROPS, EASINGS, type Keyframes } from './animate'
import { cleanSize, replaceProject } from './history'
import { isBlank } from './backdrops'
import { readEffects } from './effects'
import { TEXT_ANIMS } from './textAnim'
import { readCounter } from './counter'
import { isColor } from './mesh'
import { readExpressions } from './utils/expressionEngine'
import { readControls } from './template'
import { makeLayer, useStore, type Layer } from './store'

/** Project as JSON. Media files are not embedded, only their layers' settings and names. */
const strip = ({ img: _img, children, ...layer }: Layer): object => ({ ...layer, ...(children && { children: children.map(strip) }) })

export function serializeProject() {
  const { layers, width, height, fps, duration, audio, motionBlur, perspective, templateControls, beatMarkers } = useStore.getState()
  return JSON.stringify({
    app: 'motion-workspace', version: 1, composition: { width, height, fps, duration, motionBlur, perspective },
    audio: audio && { name: audio.name },
    layers: layers.map(strip),
    templateControls,
    beatMarkers,
  })
}

export function saveProject() {
  const url = URL.createObjectURL(new Blob([serializeProject()], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: 'project.json' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Keep only values whose type matches the default, so a bad file can't crash the editor. */
function readLayer(raw: Record<string, unknown>): Layer {
  if (!['rect', 'circle', 'text', 'image', 'adjustment', 'path', 'camera', 'group'].includes(raw?.type as string)) throw new Error('Unknown layer type')
  const layer = makeLayer(raw.type as Layer['type'])
  if (typeof raw.id === 'string') layer.id = raw.id
  const out = layer as unknown as Record<string, unknown>
  for (const key of Object.keys(layer)) {
    const value = raw[key]
    if (key !== 'keyframes' && key !== 'points' && key !== 'blobs' && key !== 'stops' && key !== 'effects' && key !== 'children' && typeof value === typeof out[key] && (typeof value !== 'number' || Number.isFinite(value))) out[key] = value
  }
  if (Array.isArray(raw.points))
    layer.points = raw.points.filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map((p) => ({ x: p.x, y: p.y, hx: Number.isFinite(p.hx) ? p.hx : 0, hy: Number.isFinite(p.hy) ? p.hy : 0 }))
  // a bad colour string would make the canvas throw, so these are checked one by one
  if (!isColor(layer.baseColor)) layer.baseColor = '#000000'
  if (Array.isArray(raw.blobs))
    layer.blobs = raw.blobs.filter((b) => isColor(b?.color) && [b.x, b.y, b.radius].every(Number.isFinite)).slice(0, 8)
      .map(({ color, x, y, radius, hard }) => ({ color, x, y, radius, hard: hard === true }))
  if (Array.isArray(raw.stops))
    layer.stops = raw.stops.filter((s) => isColor(s?.color) && Number.isFinite(s.pos)).slice(0, 8)
      .map(({ color, pos }) => ({ color, pos: Math.min(1, Math.max(0, pos)) }))
  // projects saved before typography controls keep their old look
  if (raw.fontFamily === undefined) Object.assign(layer, { fontFamily: 'Inter', fontWeight: 600, letterSpacing: 0, lineHeight: 1.2 })
  if (!TEXT_ANIMS.some(([id]) => id === layer.textAnim)) layer.textAnim = 'none'
  if (!['character', 'word', 'line'].includes(layer.animBy)) layer.animBy = 'character'
  // older projects animated the whole layer, at a fixed speed for each preset
  if (raw.animBy === undefined) Object.assign(layer, layer.textAnim === 'typewriter'
    ? { animDuration: 1.5, cursor: false } : { animBy: 'line', animDuration: layer.textAnim === 'popScale' ? 0.6 : 1 })
  layer.animDuration = Math.min(4, Math.max(0.2, layer.animDuration))
  layer.effects = readEffects(raw.effects)
  layer.counter = readCounter(raw.counter)
  if (layer.type === 'group') layer.children = Array.isArray(raw.children) ? raw.children.filter((c) => c?.type !== 'group').map(readLayer) : []
  layer.ribs = Math.min(60, Math.max(0, layer.ribs))
  const saved = (raw.keyframes ?? {}) as Keyframes
  for (const prop of PROPS) {
    const keys = Array.isArray(saved[prop]) ? saved[prop]!.filter((k) =>
      typeof k?.id === 'string' && Number.isFinite(k.time) && Number.isFinite(k.value) && EASINGS.includes(k.easing)) : []
    if (keys.length) layer.keyframes[prop] = keys.sort((a, b) => a.time - b.time)
      .map((k) => (Array.isArray(k.bezier) && k.bezier.length === 4 && k.bezier.every(Number.isFinite) ? k : { ...k, bezier: undefined }))
  }
  layer.expressions = readExpressions(raw.expressions)
  return layer
}

/** Validate parsed project data and replace the current project with it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyProject(data: any) {
  if (data?.app !== 'motion-workspace' || !Array.isArray(data.layers)) throw new Error('Not a Motion Workspace project')
  const layers: Layer[] = data.layers.map(readLayer)
  const { fps, duration, width, height } = data.composition ?? {}
  for (const l of layers) // drop missing parents and loops
    if (l.parentId && (!layers.some((p) => p.id === l.parentId) || isDescendant(layers, l.parentId, l.id))) l.parentId = ''
  const whole = (v: unknown, max: number, fallback: number) => Number.isInteger(v) && (v as number) > 0 && (v as number) <= max ? v as number : fallback
  useStore.getState().setAudio(typeof data.audio?.name === 'string' ? { name: data.audio.name, url: '', peaks: [] } : null)
  useStore.setState({ beatMarkers: Array.isArray(data.beatMarkers) ? data.beatMarkers.filter((t: unknown) => Number.isFinite(t)).slice(0, 4000) : [] })
  replaceProject({
    ...cleanSize(Number(width) || 1920, Number(height) || 1080),
    layers, fps: whole(fps, 60, 30), duration: whole(duration, 600, 10),
    perspective: Math.min(2000, Math.max(400, Number(data.composition?.perspective) || 1000)),
    templateControls: readControls(data.templateControls),
    currentTime: 0, isPlaying: false, motionBlur: data.composition?.motionBlur !== false, selectedId: null, selectedKey: null,
  })
}

export async function loadProject(file: File) {
  try {
    const data = JSON.parse(await file.text())
    if (!isBlank(useStore.getState().layers) && !confirm('Replace the current project? Unsaved changes will be lost.')) return
    applyProject(data)
  } catch (e) {
    alert(`Could not load that file: ${(e as Error).message}`)
  }
}
