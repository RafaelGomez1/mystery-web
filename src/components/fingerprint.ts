/** A ridge of the print: an SVG path and its draw-in delay (core first, outward). */
export type Ridge = { d: string; delay: number }
/** A matched ridge ending, marked in brass while comparing against the archive. */
export type Mark = { x: number; y: number; delay: number }
export type Print = { ridges: Ridge[]; marks: Mark[] }

/** The print's viewBox is 200 x 240; the finger is this ellipse inside it. */
export const FINGER = { cx: 100, cy: 122, rx: 76, ry: 98 }
const CORE = { x: 100, y: 112 }
const DRAW_SPREAD_MS = 700
const MARK_STAGGER_MS = 280
const MAX_MARKS = 7

/**
 * Builds one whorl print: a spiral from the core outward, broken into ridges of seeded random length. Each break is a
 * ridge ending, the kind of point an examiner marks. Seeded, so the same print is drawn on every load.
 */
export function buildPrint(seed = 7): Print {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const inFinger = (x: number, y: number) =>
    ((x - FINGER.cx) / (FINGER.rx - 8)) ** 2 + ((y - FINGER.cy) / (FINGER.ry - 8)) ** 2 < 1

  const pts: [number, number][] = []
  const turns = Math.PI * 2 * 17
  for (let a = 0.6; a < turns; a += 0.07) {
    const r = 2 + (5.1 * a) / (Math.PI * 2)
    const wobble = Math.sin(a * 2.5) * 0.9
    pts.push([CORE.x + (r + wobble) * Math.cos(a), CORE.y + (r * 1.2 + wobble) * Math.sin(a)])
  }

  const ridges: Ridge[] = []
  const ends: [number, number][] = []
  for (let i = 0; i < pts.length - 4; ) {
    const len = Math.floor(45 + rnd() * 115)
    const seg = pts.slice(i, i + len)
    ridges.push({
      d: 'M' + seg.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L'),
      delay: Math.round((i / pts.length) * DRAW_SPREAD_MS),
    })
    const [x, y] = seg[seg.length - 1]
    if (inFinger(x, y) && Math.hypot(x - CORE.x, y - CORE.y) > 20) ends.push([x, y])
    i += len + 3
  }

  const marks = ends
    .filter((_, j) => j % 2 === 0)
    .slice(0, MAX_MARKS)
    .map(([x, y], j) => ({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), delay: j * MARK_STAGGER_MS }))
  return { ridges, marks }
}
