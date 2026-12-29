import { useStore, type Layer } from './store'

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
  const used = new Set([layers, ...past, ...future].flat().map((l) => l.img))
  for (const l of layers) if (l.img) images.add(l.img)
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
export const replaceProject = (patch: Parameters<typeof silently>[0]) => silently({ ...patch, past: [], future: [] })

/** Re-attach an image everywhere that layer appears, so undo can't unlink it. */
export function relink(id: string, img: HTMLImageElement) {
  const { layers, past, future } = useStore.getState()
  const fix = (list: Layer[]) => list.map((l) => (l.id === id ? { ...l, img } : l))
  silently({ layers: fix(layers), past: past.map(fix), future: future.map(fix) })
}
