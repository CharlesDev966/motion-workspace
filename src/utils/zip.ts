/** Uncompressed ZIP (PNGs are already compressed). File data stays in Blobs, not in the JS heap. */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
const le = (...fields: [number, 2 | 4][]) => new Uint8Array(fields.flatMap(([v, n]) => Array.from({ length: n }, (_, i) => (v >>> (i * 8)) & 255)))

export function createZip() {
  const parts: BlobPart[] = [], index: BlobPart[] = []
  let offset = 0, files = 0, indexSize = 0
  return {
    async add(name: string, blob: Blob) {
      let crc = ~0
      for (const b of new Uint8Array(await blob.arrayBuffer())) crc = CRC[(crc ^ b) & 255] ^ (crc >>> 8)
      const path = new TextEncoder().encode(name)
      const common: [number, 2 | 4][] = [[20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [~crc >>> 0, 4], [blob.size, 4], [blob.size, 4], [path.length, 2], [0, 2]]
      parts.push(le([0x04034b50, 4], ...common), path, blob)
      index.push(le([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), path)
      offset += 30 + path.length + blob.size
      indexSize += 46 + path.length
      files++
    },
    finish: () => new Blob([...parts, ...index, le([0x06054b50, 4], [0, 4], [files, 2], [files, 2], [indexSize, 4], [offset, 4], [0, 2])], { type: 'application/zip' }),
  }
}
