import { play, sleep } from './motion'

/**
 * Writing, rubbing out and the tools that do it, cheap enough for a TV: everything is measured once, before anything
 * moves, and from there on only layers slide, grow or fade, so nothing is drawn again while a pen goes by. Moves are in
 * px: a browser that must look up a box's size to solve a % may draw every frame itself.
 */

export type Point = { x: number; y: number }
/** One line of words, copied over the note's own. */
export type Line = { w: number; box: HTMLElement; from: HTMLElement; to: HTMLElement; win: HTMLElement; text: HTMLElement; strike: HTMLElement }
type Slot = { at: number; ms: number }

export const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/** Runs when the job ends, however it ends: the signal is aborted every time. */
export function undo(signal: AbortSignal, back: () => void) {
  if (signal.aborted) back()
  else signal.addEventListener('abort', back, { once: true })
}

/** Takes back what was playing on an element a job has borrowed (a tool, the basket, the lines below). */
export function borrow(el: Element | null, signal: AbortSignal) {
  if (el) undo(signal, () => el.getAnimations?.().forEach((a) => a.cancel()))
}

export function piece(className: string, parent: Element): HTMLElement {
  const el = document.createElement('span')
  el.className = className
  parent.append(el)
  return el
}

/* ---------- lines ---------- */

/**
 * The words of `ink` as whole lines, each in a window that can be slid open or shut. `hidden`: the windows start shut.
 * The note's own words are hidden meanwhile, unless they are only going to be struck through (`strike`).
 */
export function linesOf(ink: HTMLElement | null, as: 'hidden' | 'shown' | 'strike', signal: AbortSignal): Line[] {
  const host = ink?.parentElement
  if (!ink || !host || signal.aborted) return []
  const rows = new Map<number, { text: string; x: number; y: number; w: number; h: number }[]>()
  for (const el of ink.querySelectorAll<HTMLElement>('.dk-w')) {
    const y = el.offsetTop
    rows.set(y, [...(rows.get(y) ?? []), { text: el.textContent ?? '', x: el.offsetLeft, y, w: el.offsetWidth, h: el.offsetHeight }])
  }
  // Words past the note's height are clamped: nobody writes them.
  const tall = host.clientHeight || Infinity
  const pad = (parseFloat(getComputedStyle(host).fontSize) || 16) * 0.35
  const layer = document.createElement('span')
  layer.className = 'dk-lines'
  layer.setAttribute('aria-hidden', 'true')
  const lines = [...rows.values()]
    .filter((row) => row[0].y < tall - 2)
    .map((row): Line => {
      const last = row[row.length - 1]
      const w = last.x + last.w - row[0].x + pad * 2
      const words = row.map((word) => word.text).join(' ')
      const box = piece('dk-line', layer)
      box.style.cssText = `left:${row[0].x - pad}px;top:${row[0].y}px;width:${w}px;height:${row[0].h}px;line-height:${row[0].h}px;--pad:${pad}px`
      if (as === 'shown') piece('dk-line__ghost', box).textContent = words
      const win = piece('dk-line__window', box)
      const text = piece('dk-line__words', win)
      const strike = piece('dk-line__strike', box)
      if (as !== 'strike') text.textContent = words
      if (as === 'hidden') {
        win.style.translate = `${-w}px 0px`
        text.style.translate = `${w}px 0px`
      }
      return { w, box, from: piece('dk-line__end', box), to: piece('dk-line__end dk-line__end--right', box), win, text, strike }
    })
  host.append(layer)
  undo(signal, () => layer.remove())
  if (as !== 'strike') {
    ink.style.visibility = 'hidden'
    undo(signal, () => (ink.style.visibility = ''))
  }
  return lines
}

/** Takes the copied lines away before the job is over. */
export const clearLines = (lines: Line[]) => lines[0]?.box.parentElement?.remove()

/** Where each line starts and ends on the screen, however its note is turned. */
const pathOf = (lines: Line[]) =>
  lines.map((l) => {
    const a = l.from.getBoundingClientRect()
    const b = l.to.getBoundingClientRect()
    return { a: { x: a.left, y: a.top }, b: { x: b.left, y: b.top } }
  })
export const startOf = (lines: Line[]): Point => pathOf(lines.slice(0, 1))[0].a

/** When each line is swept: by its length, with a short hop to the next one. */
function schedule(lines: Line[], ms: number, hop: number): Slot[] {
  const gap = Math.min(hop, ms * 0.08)
  const unit = (ms - gap * (lines.length - 1)) / lines.reduce((sum, l) => sum + l.w, 0)
  let t = 0
  return lines.map((l) => {
    const slot = { at: t, ms: l.w * unit }
    t += slot.ms + gap
    return slot
  })
}

/** The window slides over a line while its words stay where they are. `open`: they appear. `back`: right to left. */
export function wipe(line: Line, slot: Slot, open: boolean, back: boolean, signal: AbortSignal) {
  const far = line.w * (back ? -1 : 1)
  const [a, b] = open ? [-far, 0] : [0, far]
  const how = { duration: slot.ms, delay: slot.at, easing: 'linear' }
  void play(line.win, [{ translate: `${a}px 0px` }, { translate: `${b}px 0px` }], how, signal)
  void play(line.text, [{ translate: `${-a}px 0px` }, { translate: `${-b}px 0px` }], how, signal)
}

/* ---------- tools ---------- */

/** Moves a tool's tip along screen points, each at its time: one animation, worked out before it starts. */
function ride(tool: HTMLElement | null, points: (Point & { t: number; opacity?: number })[], ms: number, signal: AbortSignal, easing = 'linear') {
  if (!tool || signal.aborted) return sleep(ms, signal)
  const box = tool.parentElement?.getBoundingClientRect()
  borrow(tool, signal)
  const frames = points.map(({ x, y, t, opacity = 1 }) => ({
    translate: `${x - (box?.left ?? 0)}px ${y - (box?.top ?? 0)}px`,
    opacity,
    offset: Math.min(1, Math.max(0, t / ms)),
  }))
  return play(tool, frames, { duration: ms, easing }, signal)
}

/** The tool comes in from the right, from above the desk, and lands on the point. */
export function toolIn(tool: HTMLElement | null, to: Point, ms: number, signal: AbortSignal) {
  const r = remPx()
  const far = (k: number) => ({ x: to.x + 12 * r * k, y: to.y + 4.6 * r * k })
  return ride(tool, [{ ...far(1), opacity: 0, t: 0 }, { ...far(0.33), t: ms * 0.4 }, { ...to, t: ms }], ms, signal, 'cubic-bezier(0.22, 1, 0.36, 1)')
}

/** The tool lifts away up and to the right. */
export function toolOut(tool: HTMLElement | null, from: Point, ms: number, signal: AbortSignal) {
  const r = remPx()
  return ride(tool, [{ ...from, t: 0 }, { x: from.x + 11 * r, y: from.y - 4.4 * r, opacity: 0, t: ms }], ms, signal, 'cubic-bezier(0.5, 0, 0.75, 0)')
}

/** The pen goes along every line, up and down as a hand writes, and the words come out behind it. Ends where it stops. */
export async function write(lines: Line[], tool: HTMLElement | null, ms: number, signal: AbortSignal): Promise<Point> {
  const path = pathOf(lines)
  const slots = schedule(lines, ms, 130)
  const r = remPx()
  const points: (Point & { t: number })[] = []
  lines.forEach((line, i) => {
    const { a, b } = path[i]
    const { at, ms: len } = slots[i]
    const last = path[i - 1]
    if (last) points.push({ x: (last.b.x + a.x) / 2, y: (last.b.y + a.y) / 2 - 0.5 * r, t: (at + slots[i - 1].at + slots[i - 1].ms) / 2 })
    const strokes = Math.max(4, Math.round(line.w / (0.42 * r)))
    for (let j = 0; j <= strokes; j++) {
      const q = j / strokes
      const bob = (j % 2 ? -0.16 : 0.1) * (j % 3 ? 1 : 0.5) * r
      points.push({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q + bob, t: at + len * q })
    }
    wipe(line, slots[i], true, false, signal)
  })
  await ride(tool, points, ms, signal)
  return path[path.length - 1].b
}

/** Back and forth over every line, down the note like a snake. `each` plays what the sweep leaves behind it. */
export async function scrub(lines: Line[], tool: HTMLElement | null, ms: number, each: (line: Line, slot: Slot, back: boolean) => void, signal: AbortSignal): Promise<Point> {
  const path = pathOf(lines)
  const slots = schedule(lines, ms, 60)
  const r = remPx()
  const points: (Point & { t: number })[] = []
  lines.forEach((line, i) => {
    const back = i % 2 === 1
    const { at, ms: len } = slots[i]
    const [a, b] = back ? [path[i].b, path[i].a] : [path[i].a, path[i].b]
    const strokes = Math.max(3, Math.round(len / 70))
    for (let j = 0; j <= strokes; j++) {
      const q = j / strokes
      const swing = j === 0 || j === strokes ? 0 : (j % 2 ? 0.75 : -0.75) * r
      points.push({ x: a.x + (b.x - a.x) * q + swing, y: a.y + (b.y - a.y) * q + (j % 2 ? -0.12 : 0.12) * r, t: at + len * q })
    }
    each(line, slots[i], back)
  })
  await ride(tool, points, ms, signal)
  return points[points.length - 1]
}

/** The words React is about to draw, as soon as they are there: a busy TV needs more than a frame. */
export async function newInk(root: HTMLElement, signal: AbortSignal): Promise<HTMLElement | null> {
  for (let i = 0; i < 12 && !signal.aborted; i++) {
    await sleep(i ? 25 : 30, signal)
    const ink = root.querySelector<HTMLElement>('.dk-ink--unwritten')
    if (ink) return ink
  }
  return null
}
