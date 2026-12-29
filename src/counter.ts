import { textBox } from './fonts'
import { getAnimatedLayerState } from './animate'
import type { Layer } from './store'

/** Settings of a text layer's number counter. The number itself is `counterValue`, so it can be keyframed. */
export interface Counter {
  enabled: boolean
  decimals: number // 0–4
  prefix: string
  suffix: string
  useGrouping: boolean
  padZeros: number // 0–6 digits before the decimal point; for timecode, of the leading field
  formatMode: 'number' | 'timecode'
  tabularNums: boolean // every digit takes the same width
}

export const DEFAULT_COUNTER: Counter = {
  enabled: false, decimals: 0, prefix: '', suffix: '', useGrouping: true, padZeros: 0, formatMode: 'number', tabularNums: true,
}

const whole = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0))
const word = (v: unknown) => (typeof v === 'string' ? v.slice(0, 16) : '')

/** Accept counter settings from a saved file, keeping only sensible values. */
export function readCounter(raw: unknown): Counter | undefined {
  if (!raw || typeof raw !== 'object') return
  const c = raw as Partial<Counter>
  return {
    enabled: c.enabled === true, decimals: whole(c.decimals, 4), prefix: word(c.prefix), suffix: word(c.suffix),
    useGrouping: c.useGrouping !== false, padZeros: whole(c.padZeros, 6),
    formatMode: c.formatMode === 'timecode' ? 'timecode' : 'number', tabularNums: c.tabularNums !== false,
  }
}

export function formatCounter(value: number, c: Counter) {
  const size = Math.abs(Number.isFinite(value) ? value : 0)
  let body: string
  if (c.formatMode === 'timecode') {
    // a clock only shows a second once it has fully passed
    const scale = 10 ** c.decimals, t = Math.floor(size * scale + 1e-6) / scale
    const two = (n: number) => String(n).padStart(2, '0')
    const hours = Math.floor(t / 3600), minutes = Math.floor(t / 60) % 60
    const seconds = (t % 60).toFixed(c.decimals).padStart(c.decimals ? c.decimals + 3 : 2, '0')
    const lead = String(hours || minutes).padStart(Math.max(2, c.padZeros), '0')
    body = hours ? `${lead}:${two(minutes)}:${seconds}` : `${lead}:${seconds}`
  } else {
    const [digits, fraction] = size.toFixed(c.decimals).split('.')
    const padded = digits.padStart(c.padZeros, '0')
    const grouped = c.useGrouping ? padded.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : padded
    body = fraction ? `${grouped}.${fraction}` : grouped
  }
  const minus = value < 0 && /[1-9]/.test(body) ? '-' : '' // never "-0"
  return `${minus}${c.prefix}${body}${c.suffix}`
}

export const counting = (l: Layer) => l.type === 'text' && !!l.counter?.enabled

/** A layer as it should be drawn: a counter's text is its number at this moment. */
export const withCount = (l: Layer): Layer => (counting(l) ? { ...l, text: formatCounter(l.counterValue, l.counter!) } : l)

/** Width of each string; tabular figures give every digit the width of the widest one. */
export function measurer(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, tabular: boolean) {
  if (!tabular) return { digit: 0, width: (s: string) => ctx.measureText(s).width }
  const digit = Math.max(...[...'0123456789'].map((d) => ctx.measureText(d).width))
  const width = (s: string) => {
    const digits = s.replace(/\D/g, '').length
    return ctx.measureText(s.replace(/\d/g, '')).width + digits * digit
  }
  return { digit, width }
}

/** A box that fits the largest number this counter will show, so it is never squeezed while counting. */
export function counterBox(l: Layer) {
  const times = l.keyframes.counterValue?.map((k) => k.time) ?? []
  const values = [l.counterValue, ...times.map((t) => getAnimatedLayerState(l, t).counterValue)]
  const texts = values.map((v) => formatCounter(v, l.counter!))
  // the box is measured without tabular spacing, so measure with the widest digit standing in for all
  const probe = new OffscreenCanvas(1, 1).getContext('2d')!
  probe.font = `${l.fontWeight} ${l.fontSize}px "${l.fontFamily}", system-ui, sans-serif`
  const widest = [...'0123456789'].reduce((a, b) => (probe.measureText(b).width > probe.measureText(a).width ? b : a))
  const boxes = texts.map((text) => textBox({ ...l, text: l.counter!.tabularNums ? text.replace(/\d/g, widest) : text }))
  return { width: Math.max(...boxes.map((b) => b.width)), height: boxes[0].height }
}
