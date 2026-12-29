/** Curated Google Fonts and the weights each one really has (stylesheet link in index.html). */
export const FONTS: Record<string, number[]> = {
  'Plus Jakarta Sans': [400, 500, 600, 700, 800], Inter: [400, 500, 600, 700, 800, 900], Anton: [400], 'Bebas Neue': [400],
  Oswald: [400, 500, 600, 700], 'Space Grotesk': [400, 500, 600, 700], Syne: [400, 500, 600, 700, 800], Rubik: [400, 500, 600, 700, 800, 900],
  'Titan One': [400], Poppins: [400, 500, 600, 700, 800, 900], 'JetBrains Mono': [400, 500, 600, 700, 800],
}
export const nearestWeight = (family: string, weight: number) =>
  (FONTS[family] ?? [weight]).reduce((a, b) => (Math.abs(b - weight) < Math.abs(a - weight) ? b : a))
/** Canvas does not fetch web fonts by itself, so load them all before the first draw. */
export const loadFonts = () => Promise.allSettled(Object.entries(FONTS).flatMap(([f, ws]) => ws.map((w) => document.fonts.load(`${w} 32px "${f}"`))))

/** The box that holds a text layer's lines unsqueezed, so changing the type never distorts it. */
export function textBox(l: { text: string; fontFamily: string; fontWeight: number; fontSize: number; letterSpacing: number; lineHeight: number }) {
  const ctx = new OffscreenCanvas(1, 1).getContext('2d')!
  ctx.font = `${nearestWeight(l.fontFamily, l.fontWeight)} ${l.fontSize}px "${l.fontFamily}", system-ui, sans-serif`
  ctx.letterSpacing = `${l.letterSpacing}px`
  const lines = l.text.split('\n')
  return {
    width: Math.max(40, Math.ceil(Math.max(...lines.map((t) => ctx.measureText(t).width)))),
    height: Math.ceil(l.fontSize * (1.25 + (lines.length - 1) * l.lineHeight)),
  }
}
