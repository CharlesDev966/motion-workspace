import type { Layer } from './store'

export const is3D = (l: Layer) => l.threeD && (l.rotateX !== 0 || l.rotateY !== 0 || l.z !== 0)
/** Size multiplier for a point at depth z (positive is farther away). 0 when it is too close to the camera. */
export const depthScale = (perspective: number, z: number) => (perspective + z > perspective * 0.1 ? perspective / (perspective + z) : 0)

/** Project a point given in layer units (from the layer centre) into composition space. l is a world state. */
export function projector(l: Layer, width: number, height: number, perspective: number) {
  const rad = Math.PI / 180
  const cx = Math.cos(l.rotateX * rad), sx = Math.sin(l.rotateX * rad)
  const cy = Math.cos(l.rotateY * rad), sy = Math.sin(l.rotateY * rad)
  const cz = Math.cos(l.rotation * rad), sz = Math.sin(l.rotation * rad)
  return (u: number, v: number) => {
    const x = u * l.scale, y = v * l.scale
    // rotate about X, then Y, then Z
    const y1 = y * cx, z1 = y * sx
    const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy
    const px = l.x + x2 * cz - y1 * sz, py = l.y + x2 * sz + y1 * cz
    // the camera looks at the middle of the composition
    const f = depthScale(perspective, l.z + z2)
    return { x: width / 2 + (px - width / 2) * f, y: height / 2 + (py - height / 2) * f, f }
  }
}

export const corners3D = (l: Layer, width: number, height: number, perspective: number) => {
  const to = projector(l, width, height, perspective)
  const w = l.width / 2, h = l.height / 2
  return [to(-w, -h), to(w, -h), to(w, h), to(-w, h)]
}

/** Point inside a convex quad. */
export function inQuad(p: { x: number; y: number }, q: { x: number; y: number }[]) {
  const sides = q.map((a, i) => { const b = q[(i + 1) % q.length]; return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) })
  return sides.every((s) => s >= 0) || sides.every((s) => s <= 0)
}
