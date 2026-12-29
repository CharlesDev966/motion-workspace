import { useStore, type Layer } from './store'
import { importAudio } from './media'
import { BLEED } from './backdrops'

const LIMIT = 25
let pressed = false, pushedThisPress = false, applying = false
let lastSignature = '', lastTime = 0
const images = new Set<HTMLImageElement>()

addEventListener('pointerdown', () => { pressed = true; pushedThisPress = false; lastSignature = '' }, true)
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { pressed = false }, true)

/** Which layer and properties changed; '' for adds, deletes and reorders. */
function signature(a: Layer[], b: Layer[]) {
  if (a.length !== b.length || a.some((l, i) => l.id !== b[i].id)) return ''
  return b.flatMap((l, i) => l === a[i] ? [] : [l.id + Object.keys(l).filter((k) => l[k as keyof Layer] !== a[i][k as keyof Layer])]).join()
}

/** Free an image's object URL once neither the project nor the history uses it. */
function releaseImages() {
  const { layers, past, future } = useStore.getState()
  const used = new Set([layers, ...past, ...future].flat().flatMap((l) => [l, ...(l.children ?? [])]).map((l) => l.img))
  for (const img of used) if (img) images.add(img) // includes history-only images
  for (const img of images) if (!used.has(img)) { URL.revokeObjectURL(img.src); images.delete(img) }
}

useStore.subscribe((state, previous) => {
  if (applying || state.layers === previous.layers) return
  const sig = signature(previous.layers, state.layers)
  const now = performance.now()
  // one drag, or one run of typing in a field, is a single undo step
  const merge = pressed ? pushedThisPress : sig !== '' && sig === lastSignature && now - lastTime < 800
  lastSignature = sig
  lastTime = now
  pushedThisPress = pressed
  useStore.setState({ past: merge ? state.past : [...state.past, previous.layers].slice(-LIMIT), future: [] })
  releaseImages()
})

/** Change the store without recording a history step. */
function silently(patch: Partial<ReturnType<typeof useStore.getState>>) {
  applying = true
  useStore.setState(patch)
  applying = false
  lastSignature = ''
  releaseImages()
}

function step(back: boolean) {
  const { past, future, layers, selectedId } = useStore.getState()
  const target = (back ? past : future).at(-1)
  if (!target) return
  silently({
    layers: target,
    past: back ? past.slice(0, -1) : [...past, layers],
    future: back ? [...future, layers] : future.slice(0, -1),
    selectedId: target.some((l) => l.id === selectedId) ? selectedId : null,
    selectedKey: null,
  })
}
export const undo = () => step(true)
export const redo = () => step(false)

/** Start a fresh history, e.g. after loading a project. */
export const replaceProject = (patch: Parameters<typeof silently>[0]) => silently({ ...patch, drawing: null, past: [], future: [] })

/** Re-attach an image everywhere that layer appears, so undo can't unlink it. */
export function relink(id: string, img: HTMLImageElement) {
  const { layers, past, future } = useStore.getState()
  const fix = (list: Layer[]) => list.map((l) => (l.id === id ? { ...l, img } : l))
  images.add(img) // tracked even if the layer is gone by the time it decodes
  silently({ layers: fix(layers), past: past.map(fix), future: future.map(fix) })
}

/** H.264 needs even sides; area is capped at 4K to protect memory. */
export function cleanSize(width: number, height: number) {
  const even = (v: number) => Math.round(Math.min(3840, Math.max(16, v || 16)) / 2) * 2
  const w = even(width), h = even(height), k = Math.min(1, Math.sqrt((3840 * 2160) / (w * h)))
  return { width: even(w * k), height: even(h * k) }
}

/** Resize or retime the composition, keeping layers centred. History is adjusted to match. */
export function setComposition(w: number, h: number, duration: number) {
  const s = useStore.getState()
  const { width, height } = cleanSize(w, h)
  const dx = (width - s.width) / 2, dy = (height - s.height) / 2
  const fix = (list: Layer[]): Layer[] => list.map((l) => {
    const move = l.parentId ? { x: 0, y: 0 } : { x: dx, y: dy } // children follow their parent
    const keyframes = { ...l.keyframes }
    for (const axis of ['x', 'y'] as const)
      if (keyframes[axis]) keyframes[axis] = keyframes[axis]!.map((k) => ({ ...k, value: k.value + move[axis] }))
    const outPoint = l.outPoint >= s.duration ? duration : Math.min(l.outPoint, duration)
    const size = l.backdrop && { width: width * BLEED, height: height * BLEED }
    return { ...l, ...size, ...(l.children && { children: fix(l.children) }), x: l.x + move.x, y: l.y + move.y, keyframes, outPoint, inPoint: Math.min(l.inPoint, outPoint - 1 / s.fps) }
  })
  silently({
    width, height, duration, isPlaying: false, currentTime: Math.min(s.currentTime, duration - 1 / s.fps),
    layers: fix(s.layers), past: s.past.map(fix), future: s.future.map(fix),
  })
  if (duration !== s.duration && s.audio?.file) void importAudio(s.audio.file) // waveform spans the composition
}
