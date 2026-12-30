import { bulkDelete, bulkDuplicate, selectAll } from './selection'
import { useEffect } from 'react'
import { redo, undo } from './history'
import { useStore } from './store'

export function togglePlay() {
  const { isPlaying, setPlaying } = useStore.getState()
  setPlaying(!isPlaying)
}

const panels: Record<string, string> = { p: 'position', s: 'scale', r: 'rotation', t: 'opacity' }

/** Scroll a Properties row into view and flash it. */
function reveal(name: string) {
  const row = document.querySelector(`[data-prop="${name}"]`)
  row?.scrollIntoView({ block: 'nearest' })
  row?.animate([{ background: '#0ea5e966' }, { background: '#0ea5e966', offset: 0.6 }, { background: 'transparent' }], 1200)
}

export function usePlayback() {
  const isPlaying = useStore((s) => s.isPlaying)

  useEffect(() => {
    if (!isPlaying) return
    let last: number | null = null
    let frame = requestAnimationFrame(function tick(now) {
      const { currentTime, duration } = useStore.getState()
      const delta = last === null ? 0 : (now - last) / 1000
      last = now
      // loop back to the start at the end of the composition
      useStore.setState({ currentTime: (currentTime + delta) % duration })
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [isPlaying])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
        e.preventDefault()
        ;(document.activeElement as HTMLElement | null)?.blur() // drop any half-typed value
        if (key === 'y' || e.shiftKey) redo()
        else undo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') {
        e.preventDefault() // stops the browser's bookmark shortcut
        const { selectedId, duplicate } = useStore.getState()
        if (e.repeat) return
        if (useStore.getState().selectedLayerIds.length > 1) bulkDuplicate()
        else if (selectedId) duplicate(selectedId)
        return
      }
      const t = e.target as HTMLElement
      if ((e.ctrlKey || e.metaKey) && key === 'a' && !t.matches('textarea, input:not([type=checkbox]), [contenteditable]')) {
        e.preventDefault()
        selectAll()
        return
      }
      // colour swatches take no typing; selects need their own arrows and letters
      if (t.matches('textarea, select, input:not([type=color])') || e.ctrlKey || e.metaKey || e.altKey) return
      const state = useStore.getState()
      if (e.code === 'Space') {
        e.preventDefault()
        t.blur() // stops Space from also pressing a focused button
        if (!e.repeat) togglePlay()
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault()
        state.setPlaying(false)
        const { currentTime, fps, setTime } = useStore.getState()
        const step = (e.shiftKey ? 10 : 1) * (e.code === 'ArrowLeft' ? -1 : 1)
        setTime((Math.round(currentTime * fps) + step) / fps)
      } else if (e.key === 'Home' || e.key === '0') {
        e.preventDefault()
        state.setTime(0)
      } else if (e.code === 'Delete' || e.code === 'Backspace') {
        e.preventDefault()
        if (e.repeat) return // holding the key must not wipe several things
        const { selectedKey, selectedId, layers } = state
        if (selectedKey && selectedKey.layerId === selectedId) state.removeKey(selectedKey)
        else if (state.selectedLayerIds.length > 1) bulkDelete()
        else if (selectedId && !layers.find((l) => l.id === selectedId)?.locked) state.remove(selectedId)
      } else if (panels[e.key.toLowerCase()]) reveal(panels[e.key.toLowerCase()])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
