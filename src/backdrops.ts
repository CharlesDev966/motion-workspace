import { makeLayer, useStore, type Layer } from './store'
import type { Blob_ } from './mesh'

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

const blob = (color: string, x: number, y: number, radius: number): Blob_ => ({ color, x, y, radius })
const stop = (color: string, pos: number) => ({ color, pos })
const aura = (name: string, baseColor: string, grain: number, ribs: number, ...blobs: Blob_[]) =>
  ({ name, look: { fillType: 'mesh', baseColor, grain, ribs, blobs } as Partial<Layer> })

export const EDITORIAL: { name: string; look: Partial<Layer> }[] = [
  { name: 'Tangerine Glow', look: { fillType: 'gradient', gradientAngle: 60, grain: 18, fill: '#ffe6c7', fill2: '#3d1103',
    stops: [stop('#ffe6c7', 0), stop('#ffa53d', 0.25), stop('#ff6a13', 0.5), stop('#c23a06', 0.73), stop('#3d1103', 1)] } },
  aura('Collision Cobalt Aura', '#f8fafc', 28, 0, blob('#1e40af', 0.2, 0.12, 0.42), blob('#3b82f6', -0.22, -0.14, 0.38)),
  aura('Recall Violet Glow', '#09090b', 28, 0, blob('#6d28d9', 0, 0.3, 0.55), blob('#c084fc', 0, 0.42, 0.28)),
  aura('Void Smoked Indigo', '#eceae4', 40, 0, blob('#18181b', 0.16, 0.1, 0.4), blob('#6366f1', -0.18, -0.08, 0.42)),
  aura('Fluted Solar Orb', '#0b0b0c', 20, 18, blob('#ff5e1a', 0, 0, 0.42), { ...blob('#ff5e1a', 0, 0, 0.2), hard: true }, blob('#fff3e0', 0, -0.05, 0.17)),
]

/** The canvas the editor opens with. While untouched it counts as empty, so nothing asks before replacing it. */
let startup: Layer | undefined
export function applyStartupBackdrop() {
  applyBackdrop(EDITORIAL[0].look, false)
  startup = useStore.getState().layers[0]
  useStore.setState({ past: [], future: [] })
}
export const isBlank = (layers: Layer[]) => !layers.length || (layers.length === 1 && layers[0] === startup)

const mesh = (name: string, baseColor: string, grain: number, ...blobs: Blob_[]) => ({ name, baseColor, grain, blobs })

export const MESHES = [
  mesh('OS Studio Vermilion', '#f7f5f0', 35, blob('#ff4a1c', 0.3, -0.22, 0.48), blob('#ff7a45', -0.34, 0.34, 0.42), blob('#ff4a1c', 0.12, 0.52, 0.3)),
  mesh('Obsidian Amber Glow', '#090605', 25, blob('#e85d1a', 0.18, 0.42, 0.55), blob('#ff9e5e', 0.34, 0.5, 0.28), blob('#e85d1a', -0.42, -0.4, 0.3)),
  mesh('Hyperactive Aura', '#dce2f2', 45, blob('#9aa8e8', -0.3, -0.25, 0.5), blob('#ff5938', 0.3, 0.28, 0.48), blob('#9aa8e8', 0.38, -0.4, 0.3)),
  mesh('Warm Peach Ribbon', '#faf3eb', 25, blob('#f27a49', -0.28, 0.2, 0.4), blob('#f9b88b', 0.06, 0, 0.42), blob('#f27a49', 0.38, -0.24, 0.36)),
  mesh('Electric Cobalt Mist', '#070b24', 25, blob('#1f4bff', -0.22, 0.12, 0.52), blob('#38bdf8', 0.34, -0.28, 0.4), blob('#6d28d9', 0.3, 0.42, 0.38)),
  mesh('Matcha Cream', '#f4f1e4', 30, blob('#9cb86a', -0.32, 0.26, 0.48), blob('#cfdca6', 0.24, -0.26, 0.48), blob('#6f8f4e', 0.44, 0.44, 0.3)),
  mesh('Velvet Crimson', '#1c0308', 30, blob('#b3123a', -0.18, -0.06, 0.52), blob('#ff3d5a', 0.32, 0.36, 0.34), blob('#5a0a2a', 0.34, -0.34, 0.42)),
  mesh('Noir Silver', '#0b0c0e', 45, blob('#8d949e', 0.26, -0.3, 0.48), blob('#d7dbe0', 0.36, -0.42, 0.24), blob('#3b4048', -0.3, 0.34, 0.5)),
  mesh('Solar Flare', '#3a0d02', 30, blob('#ff5a00', -0.06, 0.18, 0.54), blob('#ffc233', 0.26, 0.04, 0.34), blob('#e11d48', -0.4, -0.3, 0.42)),
  mesh('Midnight Aurora', '#040a18', 25, blob('#14b8a6', -0.28, -0.14, 0.46), blob('#6d5dfc', 0.26, 0.08, 0.48), blob('#22d3ee', 0.02, 0.48, 0.3)),
]

/** Restyle the Backdrop, or create one. Always ends up locked at the bottom, as one undo step. */
export function applyBackdrop(look: Partial<Layer>, flow: boolean) {
  const { layers, width, height, duration } = useStore.getState()
  const old = findBackdrop(layers)
  const keyframes = { ...old?.keyframes }
  delete keyframes.gradientAngle // would override the preset's angle
  const next: Layer = {
    ...(old ?? makeLayer('rect')),
    name: 'Backdrop', backdrop: true, locked: true, visible: true, parentId: '',
    x: width / 2, y: height / 2, width: width * BLEED, height: height * BLEED,
    inPoint: 0, outPoint: duration, keyframes,
    stops: [], ribs: 0, fillMid: '',
    ...look, flow,
  }
  const rest = layers.filter((l) => l.id !== old?.id)
  // a template's full-frame "Background" would cover the new backdrop, so hide it (undo or the eye restores it)
  const bottom = rest[0]
  if (!old && bottom?.type === 'rect' && bottom.name === 'Background' && bottom.width >= width && bottom.height >= height)
    rest[0] = { ...bottom, visible: false }
  useStore.setState({ layers: [next, ...rest] })
}
