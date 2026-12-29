import { PROPS, EASINGS, type Keyframes } from './animate'
import { replaceProject } from './history'
import { COMP, makeLayer, useStore, type Layer } from './store'

export function saveProject() {
  const { layers, fps, duration, audio } = useStore.getState()
  // media files are not embedded, only their layers' settings and names
  const data = {
    app: 'motion-workspace', version: 1, composition: { ...COMP, fps, duration },
    audio: audio && { name: audio.name },
    layers: layers.map(({ img: _img, ...layer }) => layer),
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: 'project.json' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Keep only values whose type matches the default, so a bad file can't crash the editor. */
function readLayer(raw: Record<string, unknown>): Layer {
  if (!['rect', 'circle', 'text', 'image'].includes(raw?.type as string)) throw new Error('Unknown layer type')
  const layer = makeLayer(raw.type as Layer['type'])
  const out = layer as unknown as Record<string, unknown>
  for (const key of Object.keys(layer)) {
    const value = raw[key]
    if (key !== 'keyframes' && typeof value === typeof out[key] && (typeof value !== 'number' || Number.isFinite(value))) out[key] = value
  }
  const saved = (raw.keyframes ?? {}) as Keyframes
  for (const prop of PROPS) {
    const keys = Array.isArray(saved[prop]) ? saved[prop]!.filter((k) =>
      typeof k?.id === 'string' && Number.isFinite(k.time) && Number.isFinite(k.value) && EASINGS.includes(k.easing)) : []
    if (keys.length) layer.keyframes[prop] = keys.sort((a, b) => a.time - b.time)
  }
  return layer
}

export async function loadProject(file: File) {
  try {
    const data = JSON.parse(await file.text())
    if (data.app !== 'motion-workspace' || !Array.isArray(data.layers)) throw new Error('Not a Motion Workspace project')
    const layers: Layer[] = data.layers.map(readLayer)
    const { fps, duration } = data.composition ?? {}
    const whole = (v: unknown, max: number, fallback: number) => Number.isInteger(v) && (v as number) > 0 && (v as number) <= max ? v as number : fallback
    const current = useStore.getState()
    if (current.layers.length && !confirm('Replace the current project? Unsaved changes will be lost.')) return
    current.setAudio(typeof data.audio?.name === 'string' ? { name: data.audio.name, url: '', peaks: [] } : null)
    replaceProject({
      layers, fps: whole(fps, 60, 30), duration: whole(duration, 600, 10),
      currentTime: 0, isPlaying: false, selectedId: null, selectedKey: null,
    })
  } catch (e) {
    alert(`Could not load that file: ${(e as Error).message}`)
  }
}
