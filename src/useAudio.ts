import { useEffect } from 'react'
import { useStore } from './store'

/** Keeps one <audio> element in step with the store's clock. */
export function useAudio() {
  useEffect(() => {
    const el = new Audio()
    const sync = () => {
      const { audio, currentTime, isPlaying } = useStore.getState()
      if (!audio?.url) {
        if (el.src) { el.pause(); el.removeAttribute('src'); el.load() }
        return
      }
      if (el.src !== audio.url) el.src = audio.url
      const ended = el.duration > 0 && currentTime >= el.duration
      // only reseek on real drift while playing, so playback doesn't stutter
      if (Math.abs(el.currentTime - currentTime) > (isPlaying ? 0.2 : 0.01) && !ended) el.currentTime = currentTime
      if (!isPlaying || ended) el.pause()
      else if (el.paused) el.play().catch(() => {})
    }
    const unsubscribe = useStore.subscribe(sync)
    sync()
    return () => { unsubscribe(); el.pause(); el.removeAttribute('src'); el.load() }
  }, [])
}
