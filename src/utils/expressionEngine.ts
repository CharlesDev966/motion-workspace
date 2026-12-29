import { valueAt, keyedValue, PROPS, type Prop } from '../animate'
import type { Layer } from '../store'

export const PRESETS = [
  ['loopCycle', 'Loop Cycle'], ['loopPingPong', 'Loop Ping-Pong'], ['loopOffset', 'Loop Offset'],
  ['inertialBounce', 'Inertial Bounce'], ['floatWave', 'Ambient Float'], ['pendulum', 'Pendulum Swing'],
  ['spinContinuous', 'Continuous Spin'], ['customMath', 'Custom Formula'],
] as const
export type Preset = (typeof PRESETS)[number][0]
export interface Params { amp?: number; freq?: number; decay?: number; speed?: number; offset?: number }
export interface PropertyExpression { enabled: boolean; preset: Preset; params: Params; customFormula?: string }
export type Expressions = Partial<Record<Prop, PropertyExpression>>

/** Speed is left out: speed remapping integrates its keyframes, not expressions. */
export const canExpress = (p: Prop) => p !== 'speed'

export function defaults(preset: Preset): Params {
  return {
    floatWave: { amp: 20, freq: 0.5, offset: 0 }, pendulum: { amp: 15, freq: 1 },
    spinContinuous: { speed: 90 }, inertialBounce: { amp: 1, freq: 3, decay: 5 },
  }[preset as 'floatWave'] ?? {}
}

// ---- safe formula parser: builds closures, never runs text as code
type Vars = { t: number; v: number; index: number; dur: number }
type Node = (vars: Vars) => number
const FUNCTIONS = new Map<string, [number, (...n: number[]) => number]>([
  ['sin', [1, Math.sin]], ['cos', [1, Math.cos]], ['abs', [1, Math.abs]], ['floor', [1, Math.floor]], ['round', [1, Math.round]],
  ['min', [2, Math.min]], ['max', [2, Math.max]], ['clamp', [3, (x, lo, hi) => Math.min(hi, Math.max(lo, x))]],
])

function parse(source: string): Node | null {
  if (source.length > 200) return null
  const tokens = source.match(/\d*\.?\d+|[A-Za-z]+|\S/g) ?? []
  let at = 0
  const eat = (t: string) => tokens[at] === t && ++at > 0
  const expect = (t: string) => { if (!eat(t)) throw new Error('expected ' + t) }
  const chain = (next: () => Node, ops: Record<string, (a: number, b: number) => number>) => () => {
    let left = next()
    while (Object.hasOwn(ops, tokens[at] ?? '')) {
      const op = ops[tokens[at++]], a = left, b = next()
      left = (v) => op(a(v), b(v))
    }
    return left
  }
  const primary = (): Node => {
    const token = tokens[at++] ?? ''
    if (/^[\d.]*\d$/.test(token)) { const n = Number(token); return () => n }
    if (token === '(') { const inner = sum(); expect(')'); return inner }
    if (token === 'PI') return () => Math.PI
    if (token === 't' || token === 'v' || token === 'index' || token === 'dur') return (v) => v[token]
    const fn = FUNCTIONS.get(token)
    if (!fn) throw new Error('unknown name ' + token)
    expect('(')
    const args = [sum()]
    while (eat(',')) args.push(sum())
    expect(')')
    if (args.length !== fn[0]) throw new Error('wrong number of arguments')
    return (v) => fn[1](...args.map((a) => a(v)))
  }
  const power = (): Node => {
    const base = primary()
    if (!eat('^')) return base
    const exponent = unary()
    return (v) => base(v) ** exponent(v)
  }
  const unary = (): Node => {
    if (eat('-')) { const n = unary(); return (v) => -n(v) }
    return eat('+') ? unary() : power()
  }
  const product = chain(unary, { '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b })
  const sum: () => Node = chain(product, { '+': (a, b) => a + b, '-': (a, b) => a - b })
  try {
    const node = sum()
    return at === tokens.length ? node : null
  } catch { return null }
}

const cache = new Map<string, Node | null>()
export function compile(source: string) {
  let node = cache.get(source)
  if (node === undefined) {
    if (cache.size >= 100) cache.clear()
    cache.set(source, (node = parse(source)))
  }
  return node
}

const mod = (a: number, b: number) => ((a % b) + b) % b

/** Value of one property at a time: keyframes first, then its expression. Pure and deterministic. */
export function getAnimatedPropertyValue(layer: Layer, prop: Prop, time: number, index = 0): number {
  const value = keyedValue(layer, prop, time)
  const x = layer.expressions?.[prop]
  if (!x?.enabled || !canExpress(prop)) return value
  // scale and opacity are stored as 0..1 but edited as percentages
  const unit = prop === 'scale' || prop === 'opacity' ? 0.01 : 1
  const { amp = 0, freq = 0, decay = 0, speed = 0, offset = 0 } = { ...defaults(x.preset), ...x.params }
  const keys = layer.keyframes[prop] ?? []
  const first = keys[0]?.time ?? 0, last = keys.at(-1)?.time ?? 0, span = last - first
  let out = value

  if (x.preset === 'loopCycle' || x.preset === 'loopPingPong' || x.preset === 'loopOffset') {
    if (span > 1e-6 && time > first) {
      const into = time - first
      if (x.preset === 'loopPingPong') {
        const u = mod(into, span * 2)
        out = keyedValue(layer, prop, first + (u <= span ? u : span * 2 - u))
      } else {
        out = keyedValue(layer, prop, first + mod(into, span))
        if (x.preset === 'loopOffset') out += Math.floor(into / span) * (keys.at(-1)!.value - keys[0].value)
      }
    }
  } else if (x.preset === 'inertialBounce') {
    if (span > 1e-6 && time > last && freq > 0) {
      const h = Math.min(0.1, last - keys.at(-2)!.time)
      const velocity = (valueAt(keys, last) - valueAt(keys, last - h)) / h
      const d = time - last, w = 2 * Math.PI * freq
      out = value + (velocity * amp * Math.sin(d * w) * Math.exp(-decay * d)) / w
    }
  } else if (x.preset === 'floatWave') out = value + Math.sin(time * freq * 2 * Math.PI + offset) * amp * unit
  else if (x.preset === 'pendulum') out = value + Math.sin(time * freq * 2 * Math.PI) * amp * unit
  else if (x.preset === 'spinContinuous') out = value + (time - layer.inPoint) * speed * unit
  else {
    const node = compile(x.customFormula || 'v')
    if (node) out = node({ t: time, v: value / unit, index, dur: layer.outPoint - layer.inPoint }) * unit
  }
  return Number.isFinite(out) ? out : value
}

/** Accept only well-formed expressions from a project file. */
export function readExpressions(raw: unknown): Expressions | undefined {
  const out: Expressions = {}
  for (const prop of PROPS) {
    const x = (raw as Expressions | undefined)?.[prop]
    if (!x || !PRESETS.some(([id]) => id === x.preset)) continue
    const params: Params = {}
    for (const k of ['amp', 'freq', 'decay', 'speed', 'offset'] as const) if (Number.isFinite(x.params?.[k])) params[k] = x.params[k]
    out[prop] = { enabled: x.enabled === true, preset: x.preset, params, customFormula: typeof x.customFormula === 'string' ? x.customFormula.slice(0, 200) : undefined }
  }
  return Object.keys(out).length ? out : undefined
}
