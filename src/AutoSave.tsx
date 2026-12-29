import { useEffect, useRef, useState } from 'react'
import { applyProject, serializeProject } from './project'
import { isBlank } from './backdrops'
import { useStore } from './store'

const KEY = 'cloudie_motion_autosave', DELAY = 3000

function readSaved() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return data?.layers?.length ? data : null
  } catch { return null }
}

export default function AutoSave() {
  const [saved, setSaved] = useState(readSaved)
  const [failed, setFailed] = useState(false)
  const paused = useRef(!!saved) // never overwrite an old session before the person has chosen

  useEffect(() => {
    let timer: number | undefined
    const save = () => {
      clearTimeout(timer)
      timer = undefined
      try {
        localStorage.setItem(KEY, serializeProject())
        setFailed(false)
      } catch { setFailed(true) } // storage full or blocked
    }
    // at most one write every 3 seconds, even during continuous editing
    const unsubscribe = useStore.subscribe((s, p) => {
      if (paused.current || timer !== undefined) return
      if ((['layers', 'width', 'height', 'fps', 'duration', 'motionBlur', 'perspective', 'audio', 'templateControls'] as const).some((k) => s[k] !== p[k]))
        timer = window.setTimeout(save, DELAY)
    })
    const flush = () => { if (timer !== undefined) save() }
    addEventListener('pagehide', flush)
    return () => { flush(); unsubscribe(); removeEventListener('pagehide', flush) }
  }, [])

  const choose = (restore: boolean) => {
    if (restore && !isBlank(useStore.getState().layers) && !confirm('Replace what is on screen with the previous session?')) return
    paused.current = false
    try {
      if (restore) applyProject(saved)
      else localStorage.removeItem(KEY)
    } catch (e) {
      paused.current = true
      return alert(`Could not restore: ${(e as Error).message}`)
    }
    // save whatever is now on screen
    try { if (!isBlank(useStore.getState().layers)) localStorage.setItem(KEY, serializeProject()) } catch { setFailed(true) }
    setSaved(null)
  }

  if (!saved && !failed) return null
  return (
    <div role="status" className="fixed left-1/2 top-14 z-50 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded border border-[#3a3a3a] bg-[#262626] px-3 py-2 shadow-xl">
      {saved ? (
        <>
          <span>Restore Previous Session? Auto-save is paused until you choose.</span>
          <button onClick={() => choose(true)} className="rounded bg-sky-600 px-2 py-1 text-white hover:bg-sky-500">Restore</button>
          <button onClick={() => choose(false)} className="rounded border border-[#3a3a3a] px-2 py-1 hover:bg-[#333]">Discard</button>
        </>
      ) : <span className="text-amber-300">Auto-save failed. Use Save Project to keep your work.</span>}
    </div>
  )
}
