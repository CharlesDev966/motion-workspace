/** Small streaming GIF89a encoder: one adaptive palette per frame, index 0 reserved for transparency. */
export interface GifOptions { width: number; height: number; loop: 'infinite' | 'once'; transparent: boolean; dither: boolean }

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const u16 = (n: number) => [n & 255, n >> 8]
const bucket = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)

export function createGif({ width, height, loop, transparent, dither }: GifOptions) {
  const head = [...'GIF89a'].map((c) => c.charCodeAt(0)).concat(u16(width), u16(height), 0, 0, 0)
  // leaving the loop block out is what makes a GIF play once
  if (loop === 'infinite') head.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0)
  const parts: Uint8Array<ArrayBuffer>[] = [new Uint8Array(head)]
  // scratch buffers, reused for every frame so memory stays flat
  const count = new Uint32Array(32768), sum = new Float64Array(32768 * 3)
  const lookup = new Int16Array(32768), pixels = new Uint8Array(width * height)

  /** Median cut over a 15-bit histogram; fills `table` from slot 1. */
  function palette(data: Uint8ClampedArray, table: Uint8Array) {
    count.fill(0); sum.fill(0)
    for (let i = 0; i < data.length; i += 4) {
      if (transparent && data[i + 3] < 128) continue
      const k = bucket(data[i], data[i + 1], data[i + 2])
      count[k]++
      for (let c = 0; c < 3; c++) sum[k * 3 + c] += data[i + c]
    }
    const used: number[] = []
    for (let k = 0; k < 32768; k++) if (count[k]) used.push(k)
    const measure = (keys: number[]) => {
      let score = 0, shift = 0
      for (const s of [10, 5, 0]) {
        let lo = 31, hi = 0
        for (const k of keys) { const v = (k >> s) & 31; if (v < lo) lo = v; if (v > hi) hi = v }
        if (hi - lo > score) { score = hi - lo; shift = s }
      }
      return { keys, shift, score: score * Math.sqrt(keys.reduce((n, k) => n + count[k], 0)) }
    }
    const boxes = used.length ? [measure(used)] : []
    while (boxes.length && boxes.length < 255) {
      let best = 0
      boxes.forEach((b, i) => { if (b.score > boxes[best].score) best = i })
      const { keys, shift, score } = boxes[best]
      if (!score) break
      keys.sort((a, b) => ((a >> shift) & 31) - ((b >> shift) & 31))
      const half = keys.reduce((n, k) => n + count[k], 0) / 2
      let cut = 0, seen = 0
      while (cut < keys.length - 1 && seen < half) seen += count[keys[cut++]]
      cut = Math.max(1, cut)
      boxes.splice(best, 1, measure(keys.slice(0, cut)), measure(keys.slice(cut)))
    }
    boxes.forEach(({ keys }, i) => {
      let n = 0
      const total = [0, 0, 0]
      for (const k of keys) { n += count[k]; for (let c = 0; c < 3; c++) total[c] += sum[k * 3 + c] }
      table.set(total.map((v) => Math.round(v / n)), (i + 1) * 3)
    })
    return boxes.length
  }

  function quantize(data: Uint8ClampedArray, table: Uint8Array, colors: number) {
    lookup.fill(0)
    for (let p = 0, i = 0; p < pixels.length; p++, i += 4) {
      if (transparent && data[i + 3] < 128) { pixels[p] = 0; continue }
      // ordered dither stays still between frames, unlike error diffusion
      const d = dither ? (BAYER[((p / width) & 3) * 4 + ((p % width) & 3)] - 7.5) * 1.5 : 0
      const r = Math.max(0, Math.min(255, data[i] + d)), g = Math.max(0, Math.min(255, data[i + 1] + d)), b = Math.max(0, Math.min(255, data[i + 2] + d))
      const k = bucket(r, g, b)
      if (!lookup[k]) {
        let near = 1e9
        for (let c = 1; c <= colors; c++) {
          const dist = (table[c * 3] - r) ** 2 + (table[c * 3 + 1] - g) ** 2 + (table[c * 3 + 2] - b) ** 2
          if (dist < near) { near = dist; lookup[k] = c }
        }
      }
      pixels[p] = lookup[k]
    }
  }

  function lzw(out: number[]) {
    const table = new Map<number, number>()
    let size = 9, next = 258, bits = 0, held = 0
    let block: number[] = []
    const flush = () => { out.push(block.length); for (const v of block) out.push(v); block = [] }
    const byte = (v: number) => { block.push(v); if (block.length === 255) flush() }
    const emit = (code: number) => {
      held |= code << bits
      bits += size
      while (bits >= 8) { byte(held & 255); held >>>= 8; bits -= 8 }
    }
    out.push(8)
    emit(256) // clear
    let prefix = pixels[0]
    for (let p = 1; p < pixels.length; p++) {
      const key = (prefix << 8) | pixels[p], found = table.get(key)
      if (found !== undefined) { prefix = found; continue }
      emit(prefix)
      if (next === 4096) { emit(256); table.clear(); size = 9; next = 258 }
      else { if (next >= 1 << size) size++; table.set(key, next++) }
      prefix = pixels[p]
    }
    emit(prefix)
    emit(257) // end
    if (bits) byte(held & 255)
    if (block.length) flush()
    out.push(0)
  }

  return {
    /** `delay` is in hundredths of a second. */
    addFrame({ data }: { data: Uint8ClampedArray }, delay: number) {
      const table = new Uint8Array(768)
      quantize(data, table, palette(data, table))
      // transparent frames clear before the next one, so moving shapes leave no trail
      const out = [0x21, 0xf9, 4, transparent ? 0x09 : 0x04, ...u16(delay), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(width), ...u16(height), 0x87]
      for (const v of table) out.push(v)
      lzw(out)
      parts.push(new Uint8Array(out))
    },
    finish: () => new Blob([...parts, new Uint8Array([0x3b])], { type: 'image/gif' }),
  }
}
