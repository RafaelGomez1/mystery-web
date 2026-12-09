/**
 * The desk board layout: pure geometry, in rem, so it is the same on a laptop and on a TV (the wall root
 * scales rem). Every character is an "island" (polaroid plus a fan of post-its) placed on a loose,
 * staggered, seeded scatter: messy to look at, identical on every reload, and never overlapping.
 * A post-it keeps its slot for as long as it exists, so adding or removing notes never moves the others.
 */

export type Seeded = { id: string }

/** FNV-1a: a stable 32-bit hash of a string. */
export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** A deterministic number in [-1, 1) for (id, salt). */
export function unit(id: string, salt: string | number): number {
  return (hash(`${id}:${salt}`) % 20001) / 10000 - 1
}

/** Below 4.5rem a name no longer fits the strip on one line at the 12px floor. */
export const MIN_POLAROID_REM = 4.5
export const MAX_POLAROID_REM = 9
/** Post-it width as a share of the polaroid width, clamped in rem. */
export const NOTE_MIN_REM = 5.2
export const NOTE_MAX_REM = 10.5
export const POLAROID_RATIO = 107 / 88 // a Polaroid 600 print: square photo, fixed name strip

/** Fan slots around a polaroid, as multiples of its width: first ones hug it, later ones go further out. */
export const FAN: readonly (readonly [number, number])[] = [
  [1.1, -0.55],
  [1.12, 0.42],
  [-1.1, -0.3],
  [-1.12, 0.62],
  [0.1, 1.12],
  [0.22, -1.18],
  [1.8, 0.0],
  [-1.8, 0.12],
  [1.65, 1.1],
  [-1.65, 1.15],
]

export type Island = { id: string; noteIds: string[] }
export type NotePlacement = { id: string; x: number; y: number; rot: number; z: number }
export type IslandPlacement = {
  id: string
  /** Centre of the polaroid, rem from the board's top-left. */
  x: number
  y: number
  tilt: number
  pw: number
  ph: number
  nw: number
  notes: NotePlacement[]
}
export type DeskLayout = { islands: IslandPlacement[]; scale: number }

/** Keeps every note on the slot it first got; a freed slot is reused by the next new note of that owner. */
export function assignSlots(previous: Map<string, number>, owners: Island[]): Map<string, number> {
  const next = new Map<string, number>()
  for (const owner of owners) {
    const taken = new Set<number>()
    for (const id of owner.noteIds) {
      const slot = previous.get(id)
      if (slot !== undefined) {
        next.set(id, slot)
        taken.add(slot)
      }
    }
    for (const id of owner.noteIds) {
      if (next.has(id)) continue
      let slot = 0
      while (taken.has(slot)) slot++
      next.set(id, slot)
      taken.add(slot)
    }
  }
  return next
}

/** Offset of a slot in multiples of the polaroid width; slots past the table form a loose pile. */
export function slotOffset(slot: number): readonly [number, number] {
  const base = FAN[slot % FAN.length]
  const lap = Math.floor(slot / FAN.length)
  return [base[0] + lap * 0.14, base[1] + lap * 0.12]
}

/** Never closer to the photo than touching: a squeezed fan pulls far slots in, but not onto the name. */
export function clearOffset(offset: readonly [number, number], squeeze: number): readonly [number, number] {
  let [x, y] = [offset[0] * squeeze, offset[1] * squeeze]
  if (Math.abs(offset[1]) < 0.7) x = Math.sign(offset[0]) * Math.max(1.0, Math.abs(x))
  else if (Math.abs(offset[0]) < 0.5) y = Math.sign(offset[1]) * Math.max(1.0, Math.abs(y))
  return [x, y]
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}

/**
 * Places the islands on a width x height board (rem). Cells come from a staggered grid whose size follows the
 * board's aspect; characters are dealt to cells in a seeded order and then pushed off-centre, so the result
 * reads as scattered while each island keeps its own room.
 */
export function layoutDesk(width: number, height: number, islands: Island[], slots: Map<string, number>): DeskLayout {
  const n = islands.length
  if (n === 0 || width <= 0 || height <= 0) return { islands: [], scale: 1 }

  // The grid whose cells hold the largest polaroids: a wide board gets more columns, a short one fewer rows.
  const cellSize = (c: number) => Math.min((0.36 * width) / c, (0.44 * height) / Math.ceil(n / c))
  let cols = 1
  for (let c = 2; c <= n; c++) if (cellSize(c) > cellSize(cols) + 1e-9) cols = c
  const rows = Math.ceil(n / cols)
  const cw = width / cols
  const ch = height / rows

  // Seeded deal: stable for a given set of characters, but neighbours are not in list order.
  const seedKey = islands.map((i) => i.id).sort().join('|')
  const order = [...islands].sort((a, b) => hash(`${seedKey}>${a.id}`) - hash(`${seedKey}>${b.id}`) || a.id.localeCompare(b.id))

  const placed: IslandPlacement[] = order.map((island, index) => {
    const row = Math.floor(index / cols)
    const inRow = row === rows - 1 ? n - row * cols : cols
    const col = index - row * cols
    // The last row may be short: spread it across the full width instead of hugging the left edge.
    const cellW = width / inRow
    const jitterX = unit(island.id, 'x') * 0.22 * cellW
    const jitterY = unit(island.id, 'y') * 0.2 * ch
    const stagger = inRow > 1 ? (row % 2 === 0 ? -1 : 1) * 0.1 * cellW : 0
    const x = clamp((col + 0.5) * cellW + jitterX + stagger, cellW * 0.32, width - cellW * 0.32)
    const size = 1 + unit(island.id, 'size') * 0.1
    const pw = clamp(Math.min(0.36 * cw, 0.44 * ch) * size, MIN_POLAROID_REM, MAX_POLAROID_REM)
    const ph = pw * POLAROID_RATIO
    // The whole polaroid stays on the felt, tack included: its head (17% of the width, at least 0.7rem) is
    // centred 7.5% of the width below the top edge, so it reaches a little above it. Plus a hair of felt.
    const tackReach = Math.max(0, Math.max(0.7, pw * 0.17) / 2 - pw * 0.075)
    const edge = Math.min(ph / 2 + tackReach + 0.35, height / 2)
    const y = clamp(clamp((row + 0.5) * ch + jitterY, ch * 0.34, height - ch * 0.34), edge, height - edge)
    const nw = clamp(pw * 1.12, NOTE_MIN_REM, NOTE_MAX_REM)

    // Fan compression: far slots are pulled in so the island stays roughly inside its own cell. It depends only
    // on the cell, never on how many notes exist, so a new note never moves the others.
    const reach = 1.8 * pw + nw / 2
    const room = Math.min(cellW, cw) * 0.56
    const squeeze = clamp(room / reach, 0.5, 1)

    // A post-it never leaves the board: its box (an estimated height) is clamped inside the felt.
    const nh = nw * 0.8
    const inside = (v: number, half: number, limit: number) => (limit <= half * 2 + 0.4 ? limit / 2 : clamp(v, half + 0.2, limit - half - 0.2))
    const notes: NotePlacement[] = island.noteIds.map((id, k) => {
      const slot = slots.get(id) ?? k
      const [ox, oy] = clearOffset(slotOffset(slot), squeeze)
      return {
        id,
        x: inside(x + ox * pw, nw / 2, width),
        y: inside(y + oy * pw, nh / 2, height),
        rot: unit(id, 'rot') * 4.5,
        z: k + 1,
      }
    })
    return { id: island.id, x, y, tilt: unit(island.id, 'tilt') * 3, pw, ph, nw, notes }
  })

  return { islands: placed, scale: Math.min(1, (cw * ch) / (14 * 12)) }
}
