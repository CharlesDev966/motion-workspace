import { makeLayer, useStore, type Layer } from './store'

/** Backdrops are this much larger than the frame, so depth and shake don't expose their edges. */
export const BLEED = 1.6

export interface Preset { name: string; fill: string; fillMid: string; fill2: string; angle: number }
const preset = (name: string, fill: string, fillMid: string, fill2: string, angle: number): Preset =>
  ({ name, fill, fillMid, fill2, angle })

export const PRESETS = [
  preset('Midnight Indigo', '#0b1026', '#27206b', '#4f46a5', 60),
  preset('Sunset Warmth', '#4a1942', '#d1495b', '#f6b352', 75),
  preset('Cyber Neon', '#12002f', '#7b2ff7', '#00e5ff', 35),
  preset('Emerald Mist', '#04201c', '#0f766e', '#a7f3d0', 65),
  preset('Obsidian Gold', '#070707', '#2a2112', '#b8902f', 50),
  preset('Cotton Candy', '#ffafcc', '#cdb4db', '#a2d2ff', 30),
  preset('Ocean Deep', '#020c1f', '#064273', '#1aa6b7', 90),
  preset('Studio Dark', '#0e0f12', '#23262d', '#3a3f4a', 90),
  preset('Rose Quartz', '#4c1d3f', '#be5985', '#fbd0d9', 55),
  preset('Arctic Dawn', '#dbeafe', '#bfdbfe', '#fde2e4', 80),
  preset('Ember Glow', '#140303', '#7f1d1d', '#f97316', 70),
  preset('Ultraviolet', '#1a0533', '#5b21b6', '#e879f9', 45),
]

const isBackdrop = (l: Layer, i: number) => l.backdrop || (i === 0 && l.type === 'rect' && l.name === 'Backdrop')
export const findBackdrop = (layers: Layer[]) => layers.find(isBackdrop)

/** Restyle the Backdrop, or create one. Always ends up locked at the bottom, as one undo step. */
export function applyBackdrop(p: Preset, flow: boolean) {
  const { layers, width, height, duration } = useStore.getState()
  const old = findBackdrop(layers)
  const keyframes = { ...old?.keyframes }
  delete keyframes.gradientAngle // would override the preset's angle
  const next: Layer = {
    ...(old ?? makeLayer('rect')),
    name: 'Backdrop', backdrop: true, locked: true, visible: true, parentId: '',
    x: width / 2, y: height / 2, width: width * BLEED, height: height * BLEED,
    inPoint: 0, outPoint: duration, keyframes,
    fillType: 'gradient', fill: p.fill, fillMid: p.fillMid, fill2: p.fill2, gradientAngle: p.angle, flow,
  }
  const rest = layers.filter((l) => l.id !== old?.id)
  // a template's full-frame "Background" would cover the new backdrop, so hide it (undo or the eye restores it)
  const bottom = rest[0]
  if (!old && bottom?.type === 'rect' && bottom.name === 'Background' && bottom.width >= width && bottom.height >= height)
    rest[0] = { ...bottom, visible: false }
  useStore.setState({ layers: [next, ...rest] })
}
