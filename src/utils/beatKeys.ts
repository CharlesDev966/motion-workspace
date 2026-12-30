import type { Bezier, Keyframe } from '../animate'

export type Style = 'pulse' | 'toggle' | 'step'
export const CURVES: Record<string, Pick<Keyframe, 'easing' | 'bezier'>> = {
  'Ease Out': { easing: 'easeOut' }, Overshoot: { easing: 'easeOut', bezier: [0.34, 1.56, 0.64, 1] as Bezier }, Linear: { easing: 'linear' },
}
interface Options { style: Style; base: number; peak: number; ms: number; curve: string; start: number; end: number; fps: number }

/** Keys for [start, end); existing keys outside that range are kept. */
export function beatKeys(old: Keyframe[], beats: number[], o: Options): Keyframe[] {
  const first = Math.round(o.start * o.fps), last = Math.round(o.end * o.fps) - 1
  const hits = [...new Set(beats.map((t) => Math.round(t * o.fps)))].filter((f) => f >= first && f <= last)
  if (!hits.length) return old
  const length = Math.max(1, Math.round((o.ms / 1000) * o.fps)), curve = CURVES[o.curve]
  const made = new Map<number, Keyframe>()
  const put = (f: number, value: number, ease = CURVES.Linear, keep = false) => {
    if (f < first || f > last || (keep && made.has(f))) return
    made.set(f, { id: crypto.randomUUID(), time: f / o.fps, value, ...ease })
  }
  let value = o.base
  hits.forEach((f, i) => {
    const next = hits[i + 1] ?? last + 1
    const settle = Math.max(f + 1, Math.min(f + length, next - 1))
    if (o.style === 'pulse') {
      put(f - 1, o.base, CURVES.Linear, true) // one-frame attack
      put(f, o.peak, curve)
      put(settle, o.base)
    } else { // hold, then move to the new value starting on the beat
      const to = o.style === 'step' ? o.base + o.peak * (i + 1) : i % 2 ? o.base : o.peak
      put(f, value, curve)
      put(settle, to)
      value = to
    }
  })
  const kept = old.filter((k) => Math.round(k.time * o.fps) < first || Math.round(k.time * o.fps) > last)
  return [...kept, ...made.values()].sort((a, b) => a.time - b.time)
}
