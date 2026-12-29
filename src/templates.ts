import { isBlank } from './backdrops'
import type { Bezier, Keyframe } from './animate'
import { replaceProject } from './history'
import { makeLayer, useStore, type Layer, type LayerType } from './store'

const out: Bezier = [0.16, 1, 0.3, 1], pop: Bezier = [0.34, 1.56, 0.64, 1], inOut: Bezier = [0.65, 0, 0.35, 1]
/** [time, value, curve towards the next key] */
const keys = (...list: [number, number, Bezier?][]): Keyframe[] =>
  list.map(([time, value, bezier]) => ({ id: crypto.randomUUID(), time, value, easing: 'linear', bezier }))
const layer = (type: LayerType, name: string, patch: Partial<Layer>): Layer => ({ ...makeLayer(type), name, ...patch })
const gradient = (fill: string, fill2: string, gradientAngle = 0) => ({ fillType: 'gradient' as const, fill, fill2, gradientAngle })

function lowerThird(): Layer[] {
  const slide = (start: number) => keys([start, -500, out], [start + 0.8, 560], [5, 560, inOut], [5.6, -500])
  return [
    layer('rect', 'Bar', { x: 560, y: 870, width: 880, height: 180, mask: 'rounded', ...gradient('#1d4ed8', '#0891b2'), motionBlur: true, keyframes: { x: slide(0) } }),
    layer('text', 'Headline', { x: 560, y: 845, width: 800, height: 90, fontSize: 76, text: 'ADA OKAFOR', motionBlur: true, keyframes: { x: slide(0.15) } }),
    layer('text', 'Subtitle', { x: 560, y: 920, width: 800, height: 50, fontSize: 38, text: 'Creative Director', fill: '#cffafe', keyframes: { x: slide(0.3) } }),
  ]
}

function promo(): Layer[] {
  const full = { x: 540, y: 960 }
  const badge = layer('circle', 'Badge', {
    x: 540, y: 660, width: 420, height: 420, ...gradient('#facc15', '#f97316', 45), motionBlur: true,
    keyframes: {
      scale: keys([0.3, 0, pop], [1, 1]),
      y: keys([1, 660, out], [1.4, 610, inOut], [1.8, 660, out], [2.2, 635, inOut], [2.6, 660]),
    },
  })
  const line = (name: string, text: string, y: number, fontSize: number, inPoint: number) =>
    layer('text', name, { x: 540, y, width: 820, height: fontSize * 1.3, fontSize, text, inPoint, outPoint: 8, textAnim: 'fadeUp' })
  return [
    layer('rect', 'Background', { ...full, width: 1080, height: 1920, ...gradient('#4c1d95', '#db2777', 60), keyframes: { gradientAngle: keys([0, 60], [7.9, 120]) } }),
    layer('rect', 'Card', { ...full, width: 920, height: 1500, mask: 'rounded', fill: '#111827', opacity: 0.55 }),
    badge,
    layer('text', 'Badge text', { x: 0, y: 0, width: 340, fontSize: 96, text: '50% OFF', fill: '#111827', parentId: badge.id }),
    line('Headline', 'Summer Sale', 1100, 130, 1),
    line('Details', 'This weekend only', 1270, 60, 1.5),
    line('Call to action', 'Shop now', 1520, 72, 2.1),
  ]
}

function reveal(): Layer[] {
  return [
    layer('rect', 'Background', { width: 1920, height: 1080, ...gradient('#0f172a', '#1e293b', 90) }),
    layer('text', 'Title', {
      y: 500, width: 1200, height: 220, fontSize: 170, text: 'YOUR BRAND', ...gradient('#ffffff', '#7dd3fc', 90),
      matte: 'alpha', shadow: true, shadowColor: '#000000', shadowBlur: 24, shadowY: 12,
      keyframes: { scale: keys([0, 1.08, out], [2, 1]) },
    }),
    layer('rect', 'Wipe matte', { y: 500, width: 1400, height: 360, fill: '#ffffff', keyframes: { x: keys([0.2, -440, inOut], [1.6, 960]) } }),
    layer('text', 'Tagline', { y: 660, width: 900, height: 70, fontSize: 48, text: 'Made to move', fill: '#94a3b8', inPoint: 1.4, outPoint: 5, textAnim: 'fadeUp' }),
  ]
}

export const templates = [
  { name: 'Lower Third Title', about: '16:9, 6s. Sliding bar with headline and subtitle.', width: 1920, height: 1080, duration: 6, preview: 2, build: lowerThird },
  { name: 'Social Promo Card', about: '9:16, 8s. Gradient card, bouncing badge, fade-up text.', width: 1080, height: 1920, duration: 8, preview: 4, build: promo },
  { name: 'Logo / Text Reveal', about: '16:9, 5s. Track matte wipe with a soft shadow.', width: 1920, height: 1080, duration: 5, preview: 2.5, build: reveal },
]

/** Replace the project with a fresh copy of a template. Returns false if the user cancels. */
export function loadTemplate({ width, height, duration, preview, build }: (typeof templates)[number]) {
  const state = useStore.getState()
  if (!isBlank(state.layers) && !confirm('Replace the current project? Unsaved changes will be lost.')) return false
  state.setAudio(null)
  replaceProject({
    width, height, duration, fps: 30, motionBlur: true, currentTime: preview, isPlaying: false, selectedId: null, selectedKey: null,
    layers: build().map((l) => ({ ...l, outPoint: Math.min(l.outPoint, duration) })),
  })
  return true
}
