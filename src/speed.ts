import { getAnimatedLayerState, valueAt, type Keyframe } from './animate'
import { useStore, type Layer } from './store'

/** The time a group's children see at time t: speed integrated from the in point. A pure function, so scrubbing and export agree. */
export function remapTime(l: Layer, t: number) {
  const keys = l.keyframes.speed, { duration, fps } = useStore.getState()
  let local = l.inPoint
  if (!keys?.length) local += ((t - l.inPoint) * l.speed) / 100
  else {
    const step = 1 / fps
    for (let at = l.inPoint; at < t - 1e-6; at += step) {
      const d = Math.min(step, t - at)
      local += (d * Math.max(0, valueAt(keys, at + d / 2))) / 100
    }
  }
  // fast playback holds the last frame instead of running past the end of the composition
  return Math.min(local, duration - 1 / fps)
}

export const RAMPS = [['dip', 'Smooth Slow-Mo Dip'], ['surge', 'Speed Surge'], ['freeze', 'Freeze Frame at Playhead'], ['reset', 'Reset']] as const

export function applyRamp(id: string, ramp: (typeof RAMPS)[number][0]) {
  const { layers, currentTime, fps } = useStore.getState()
  const l = layers.find((o) => o.id === id)
  if (!l || l.locked) return
  const key = (time: number, value: number, easing: Keyframe['easing'] = 'easeInOut'): Keyframe => ({ id: crypto.randomUUID(), time: Math.round(time * fps) / fps, value, easing })
  const at = (f: number) => l.inPoint + (l.outPoint - l.inPoint) * f
  const now = getAnimatedLayerState(l, currentTime).speed
  let speed: Keyframe[] = []
  if (ramp === 'dip' || ramp === 'surge') {
    const peak = ramp === 'dip' ? 25 : 300
    speed = [key(at(0.2), 100), key(at(0.4), peak), key(at(0.6), peak), key(at(0.8), 100)]
  } else if (ramp === 'freeze') {
    // keep what came before the playhead, then drop to 0 within one frame
    speed = [...(l.keyframes.speed ?? []).filter((k) => k.time < currentTime - 1.5 / fps),
      key(currentTime - 1 / fps, now || 100, 'linear'), key(currentTime, 0, 'linear')].filter((k) => k.time >= 0)
  }
  const keyframes = { ...l.keyframes, speed }
  useStore.setState({ layers: layers.map((o) => (o.id === id ? { ...o, speed: 100, keyframes } : o)) })
}
