import { counterBox, counting } from './counter'
import { textBox } from './fonts'
import { isColor } from './mesh'
import type { Prop } from './animate'
import type { Layer } from './store'

export type PropType = 'text' | 'counterValue' | 'fillColor' | 'strokeColor' | 'imageSrc' | 'numberSlider'
export interface TemplateControl {
  id: string; label: string; layerId: string; propType: PropType; propKey?: string
  min?: number; max?: number; step?: number
}

/** Numeric properties that can be pinned: [name, min, max, step, stored-per-shown unit]. */
export const SLIDERS: Record<string, [string, number, number, number, number]> = {
  scale: ['Scale %', 1, 400, 1, 0.01], opacity: ['Opacity %', 0, 100, 1, 0.01], rotation: ['Rotation', -360, 360, 1, 1],
  trimEnd: ['Trim End %', 0, 100, 1, 1], strokeWidth: ['Stroke Width', 1, 40, 1, 1], fontSize: ['Font Size', 8, 400, 1, 1],
}
const TYPE_NAMES: Record<PropType, string> = { text: 'Text', counterValue: 'Number', fillColor: 'Fill', strokeColor: 'Stroke', imageSrc: 'Image', numberSlider: '' }

/** Pre-composed layers live inside their group, so look there too. */
export const findLayer = (layers: Layer[], id: string): Layer | undefined =>
  layers.find((l) => l.id === id) ?? layers.flatMap((l) => l.children ?? []).find((l) => l.id === id)

export const mapLayer = (layers: Layer[], id: string, fn: (l: Layer) => Layer): Layer[] =>
  layers.map((l) => l.id === id ? fn(l) : l.children?.some((c) => c.id === id) ? { ...l, children: mapLayer(l.children, id, fn) } : l)

export const controlKey = (c: Pick<TemplateControl, 'layerId' | 'propType' | 'propKey'>) => `${c.layerId}/${c.propType}/${c.propKey ?? ''}`

export function newControl(layer: Layer, propType: PropType, propKey?: string): TemplateControl {
  const [name, min, max, step] = SLIDERS[propKey ?? ''] ?? [TYPE_NAMES[propType]]
  return { id: crypto.randomUUID(), label: `${layer.name} — ${name}`, layerId: layer.id, propType, propKey, min, max, step }
}

/** The stored property a control drives. */
export const fieldOf = (c: TemplateControl) =>
  ({ text: 'text', counterValue: 'counterValue', fillColor: 'fill', strokeColor: 'strokeColor', imageSrc: 'img', numberSlider: c.propKey })[c.propType] as keyof Layer

/**
 * A keyframed property changes one existing key, so no new animation is invented:
 * a counter's last key is its target; anything else takes the key nearest the playhead.
 */
export function valueKey(layer: Layer, c: TemplateControl, time: number) {
  const keys = layer.keyframes[fieldOf(c) as Prop]
  if (!keys?.length) return undefined
  if (c.propType === 'counterValue') return keys.at(-1)
  return keys.reduce((best, k) => (Math.abs(k.time - time) < Math.abs(best.time - time) ? k : best))
}

export function withValue(layer: Layer, c: TemplateControl, value: unknown, time: number): Layer {
  if (layer.locked && !layer.backdrop) return layer
  const field = fieldOf(c)
  if (c.propType === 'imageSrc') {
    const img = value as HTMLImageElement
    // keep the same on-screen area with the new picture's shape, so repeated swaps don't shrink it
    const k = Math.sqrt((layer.width * layer.height) / (img.naturalWidth * img.naturalHeight))
    return { ...layer, img, width: img.naturalWidth * k, height: img.naturalHeight * k }
  }
  if (c.propType === 'fillColor' || c.propType === 'strokeColor') return isColor(value as string) ? { ...layer, [field]: value } : layer
  if (c.propType === 'text') {
    const next = { ...layer, text: String(value) }
    return counting(layer) ? layer : { ...next, ...textBox(next) }
  }
  if (!Number.isFinite(value)) return layer
  const stored = (value as number) * (SLIDERS[c.propKey ?? '']?.[4] ?? 1)
  const key = valueKey(layer, c, time)
  const next: Layer = key
    ? { ...layer, keyframes: { ...layer.keyframes, [field]: layer.keyframes[field as Prop]!.map((k) => (k === key ? { ...k, value: stored } : k)) } }
    : { ...layer, [field]: stored }
  if (c.propType === 'counterValue') return { ...next, ...counterBox(next) }
  return c.propKey === 'fontSize' ? { ...next, ...(counting(next) ? counterBox(next) : textBox(next)) } : next
}

/** Visible text, counters and up to three distinct accent colours. */
export function detectInputs(layers: Layer[]): TemplateControl[] {
  const found: TemplateControl[] = [], colors = new Set<string>()
  const colorful = (hex: string) => {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    return Math.max(...rgb) - Math.min(...rgb) > 40
  }
  for (const l of [...layers].reverse().flatMap((v) => [v, ...(v.children ?? [])])) {
    if (!l.visible || l.backdrop) continue
    if (l.type === 'text') found.push(newControl(l, counting(l) ? 'counterValue' : 'text'))
    if (['rect', 'circle', 'text', 'path'].includes(l.type) && l.fillType === 'solid' && colors.size < 3 && colorful(l.fill) && !colors.has(l.fill)) {
      colors.add(l.fill)
      found.push(newControl(l, 'fillColor'))
    }
  }
  return found
}

/** Accept only well-formed controls from a project file. */
export function readControls(raw: unknown): TemplateControl[] {
  if (!Array.isArray(raw)) return []
  const num = (v: unknown) => (Number.isFinite(v) ? (v as number) : undefined)
  return raw.filter((c) => typeof c?.id === 'string' && typeof c.layerId === 'string' && Object.hasOwn(TYPE_NAMES, c.propType)
    && (c.propType !== 'numberSlider' || Object.hasOwn(SLIDERS, c.propKey))).slice(0, 100)
    .map((c) => ({ id: c.id, label: String(c.label ?? '').slice(0, 80), layerId: c.layerId, propType: c.propType,
      propKey: typeof c.propKey === 'string' ? c.propKey : undefined, min: num(c.min), max: num(c.max), step: num(c.step) }))
}
