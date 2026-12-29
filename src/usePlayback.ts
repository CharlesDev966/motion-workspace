import { useEffect } from 'react'
import { redo, undo } from './history'
import { useStore } from './store'

export function togglePlay() {
  const { isPlaying, setPlaying } = useStore.getState()
  setPlaying(!isPlaying)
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
        if (selectedId && !e.repeat) duplicate(selectedId)
        return
      }
      const t = e.target as HTMLElement
      if (t.matches('textarea, input:not([type=color])')) return
      const { selectedKey, removeKey } = useStore.getState()
      if ((e.code === 'Delete' || e.code === 'Backspace') && selectedKey) removeKey(selectedKey)
      if (e.code !== 'Space') return
      e.preventDefault()
      t.blur() // stops Space from also pressing a focused button
      if (!e.repeat) togglePlay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
