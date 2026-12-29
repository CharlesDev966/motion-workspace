import { create } from 'zustand'

export type LayerType = 'rect' | 'circle' | 'text'
export interface Layer {
  id: string; name: string; type: LayerType
  x: number; y: number // centre of the layer
  width: number; height: number; scale: number; rotation: number; opacity: number
  fill: string; text: string; fontSize: number
  visible: boolean; locked: boolean
  inPoint: number; outPoint: number // seconds
}
export const COMP = { width: 1920, height: 1080 }
export const isActive = (l: Layer, t: number) => l.visible && t >= l.inPoint && t < l.outPoint

interface State {
  layers: Layer[] // bottom to top
  selectedId: string | null
  currentTime: number
  duration: number
  fps: number
  isPlaying: boolean
  setTime: (t: number) => void
  setPlaying: (p: boolean) => void
  add: (type: LayerType) => void
  update: (id: string, patch: Partial<Layer>) => void
  remove: (id: string) => void
  move: (fromId: string, toId: string) => void
  select: (id: string | null) => void
}

export const useStore = create<State>()((set) => ({
  duration: 10, fps: 30, isPlaying: false,
  setTime: (t) => set((s) => ({ currentTime: Math.min(s.duration - 1 / s.fps, Math.max(0, t)) })),
  setPlaying: (isPlaying) => set({ isPlaying }),
  layers: [], selectedId: null, currentTime: 0,
  add: (type) => set((s) => {
    const n = s.layers.filter((l) => l.type === type).length + 1
    const offset = (s.layers.length % 8) * 40
    const layer: Layer = {
      id: crypto.randomUUID(), type,
      name: `${{ rect: 'Rectangle', circle: 'Circle', text: 'Text' }[type]} ${n}`,
      x: COMP.width / 2 + offset, y: COMP.height / 2 + offset,
      width: type === 'text' ? 520 : type === 'circle' ? 300 : 400,
      height: type === 'text' ? 120 : 300,
      scale: 1, rotation: 0, opacity: 1,
      fill: { rect: '#4f8cff', circle: '#ff8a4c', text: '#ffffff' }[type],
      text: 'Your text', fontSize: 96, visible: true, locked: false, inPoint: 0, outPoint: s.duration,
    }
    return { layers: [...s.layers, layer], selectedId: layer.id }
  }),
  update: (id, patch) => set((s) => ({ layers: s.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
  remove: (id) => set((s) => ({
    layers: s.layers.filter((l) => l.id !== id),
    selectedId: s.selectedId === id ? null : s.selectedId,
  })),
  move: (fromId, toId) => set((s) => {
    const layers = [...s.layers]
    const from = layers.findIndex((l) => l.id === fromId)
    const to = layers.findIndex((l) => l.id === toId)
    if (from < 0 || to < 0) return s
    layers.splice(to, 0, ...layers.splice(from, 1))
    return { layers }
  }),
  select: (selectedId) => set({ selectedId }),
}))
