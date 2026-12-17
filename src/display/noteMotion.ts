import ball from '../styles/postit/ball.png'
import { borrow, clearLines, linesOf, newInk, piece, remPx, scrub, startOf, toolIn, toolOut, undo, wipe, write, type Point } from './handwriting'
import { play, sleep } from './motion'
import { FIXED_MS, type Phase } from './noteStage'

/**
 * The choreography of each note job, as one async function per kind. Every step is timed from the job's Phase so
 * the whole thing ends with the job (and halves with it under a backlog). The sound cues are scheduled from the
 * same numbers (`cues`), so what is heard matches what is seen. TVs have weak graphics: see handwriting.ts for the
 * rules every move here follows. What a job borrows or adds goes back when its signal is aborted, as it always is.
 */

export type Fx = {
  /** The pad a new post-it is written on. */
  layer: HTMLDivElement | null
  /** Over the notes and the basket: where the paper ball flies. */
  air: HTMLDivElement | null
  bin: HTMLDivElement | null
  marker: HTMLDivElement | null
  pencil: HTMLDivElement | null
  eraser: HTMLDivElement | null
}

/** How much the fixed part of a job is stretched: 1 normally, 0.5 under a backlog. */
function scale(phase: Phase, book: boolean): number {
  const fixed = FIXED_MS[book ? 'book' : 'postit'][phase.kind]
  return fixed > 0 ? Math.max(0, phase.ms - phase.typeMs - phase.eraseMs) / fixed : 1
}

const center = (el: Element): Point => {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}
const tiltOf = (note: HTMLElement) => getComputedStyle(note).getPropertyValue('--rot').trim() || '0deg'
/** A frame for React to draw the next step's words before the pen starts on them. */
const RENDER_MS = 30

/** The tool comes, writes the words of `ink` and leaves; resolves with the leaving, so a job can carry on meanwhile. */
async function penOn(ink: HTMLElement | null, tool: HTMLElement | null, ms: { in: number; write: number; out: number }, signal: AbortSignal): Promise<{ gone: Promise<void> }> {
  const lines = linesOf(ink, 'hidden', signal)
  if (lines.length === 0) {
    await sleep(ms.in + ms.write, signal)
    return { gone: sleep(ms.out, signal) }
  }
  if (ms.in > 0) await toolIn(tool, startOf(lines), ms.in, signal)
  const end = await write(lines, tool, ms.write, signal)
  return { gone: toolOut(tool, end, ms.out, signal) }
}

/* ---------- post-it ---------- */

/** The sheet leaning away by so many degrees: the paper stays flat, only shorter. */
const lean = (...steps: [degrees: number, offset?: number][]): Keyframe[] => steps.map(([d, offset]) => ({ scale: `1 ${1 - 0.0052 * d}`, ...(offset === undefined ? {} : { offset }) }))

/** Written on the pad in the board's corner, peeled off, carried to its place and stuck down. */
export async function stickPostIt(note: HTMLElement, phase: Phase, fx: Fx, signal: AbortSignal) {
  const k = scale(phase, false)
  const r = remPx()
  const paper = note.querySelector<HTMLElement>('.dk-note__paper')
  const shadow = note.querySelector<HTMLElement>('.dk-note__shadow')
  const pad = document.createElement('div')
  pad.className = 'dk-pad'
  pad.setAttribute('aria-hidden', 'true')
  pad.innerHTML = '<i></i><i></i><i></i>'
  fx.layer?.append(pad)
  undo(signal, () => pad.remove())

  const from = center(pad)
  const to = center(note)
  const dx = from.x - to.x
  const dy = from.y - to.y
  const off = 14 * r
  const at = (x: number, y: number) => `${x - note.offsetWidth / 2}px ${y - note.offsetHeight / 2}px`
  const padAt = (y: number) => `${-pad.offsetWidth / 2}px ${y - pad.offsetHeight / 2}px`
  const cast = (x: number, y: number) => `${x * r}px ${y * r}px`
  const held = { translate: at(dx, dy), rotate: '-5deg', scale: '1.12' }
  const near = { translate: at(0, 0), rotate: tiltOf(note), scale: '1.04' }
  const below = { ...held, translate: at(dx, dy + off) }
  const mid = { translate: at(dx * 0.45, dy * 0.45 - 2.2 * r), scale: '1.1', offset: 0.5 }
  const padUp = [{ translate: padAt(off) }, { translate: padAt(0) }]
  const padDown = [...padUp].reverse()
  void play(shadow, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 }, signal)

  // 1. The pad comes in from the bottom edge, the top sheet already on it.
  void play(pad, padUp, { duration: 400 * k }, signal)
  await play(note, [below, held], { duration: 400 * k }, signal)
  // 2. The marker writes it.
  await penOn(note.querySelector<HTMLElement>('.dk-ink'), fx.marker, { in: 260 * k, write: phase.typeMs, out: 260 * k }, signal)
  // 3. Peeled: the bottom edge comes up first, the glue strip lets go last.
  void play(shadow, [{ opacity: 0, translate: cast(0, 0.2) }, { opacity: 0.5, translate: cast(0.5, 1.1) }], { duration: 320 * k, easing: 'ease-in' }, signal)
  await play(paper, lean([0], [34]), { duration: 320 * k, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' }, signal)
  // 4. Carried to its place, relaxing in the air; the pad goes back down.
  void play(pad, padDown, { duration: 480 * k, delay: 100 * k, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }, signal)
  void play(paper, lean([34], [16], [12]), { duration: 600 * k, easing: 'ease-out' }, signal)
  void play(
    shadow,
    [
      { opacity: 0.5, translate: cast(0.5, 1.1) },
      { opacity: 0.45, translate: cast(1, 2), offset: 0.5 },
      { opacity: 0.7, translate: cast(0.4, 0.8) },
    ],
    { duration: 600 * k, easing: 'ease-in-out' },
    signal,
  )
  await play(note, [held, mid, near], { duration: 600 * k, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }, signal)
  // 5. Stuck: pressed flat, the free edge flutters and settles.
  void play(note, [near, { ...near, scale: '0.992' }, { ...near, scale: '1' }], { duration: 240 * k, easing: 'ease-out' }, signal)
  void play(shadow, [{ opacity: 0.7, translate: cast(0.4, 0.8) }, { opacity: 1, translate: cast(0, 0.22) }], { duration: 280 * k, easing: 'ease-out' }, signal)
  await play(paper, lean([12], [-1, 0.3], [7, 0.6], [0]), { duration: 620 * k, easing: 'ease-out' }, signal)
}

/** Lifted a little, the old words struck through with the marker, then the new ones written. */
export async function rewritePostIt(note: HTMLElement, phase: Phase, fx: Fx, toWrite: () => void, signal: AbortSignal) {
  const k = scale(phase, false)
  const r = remPx()
  const lines = linesOf(note.querySelector<HTMLElement>('.dk-ink'), 'strike', signal)
  const [low, high] = [{ translate: `0px ${0.22 * r}px` }, { translate: `${0.3 * r}px ${0.7 * r}px` }]
  void play(note, [{ scale: '1' }, { scale: '1.04', offset: 0.1 }, { scale: '1.04', offset: 0.9 }, { scale: '1' }], { duration: phase.ms, easing: 'ease-out' }, signal)
  void play(note.querySelector('.dk-note__shadow'), [low, { ...high, offset: 0.1 }, { ...high, offset: 0.9 }, low], { duration: phase.ms }, signal)
  await sleep(150 * k, signal)
  if (signal.aborted) return
  if (lines.length > 0) {
    await toolIn(fx.marker, startOf(lines), 250 * k, signal)
    await scrub(
      lines,
      fx.marker,
      phase.eraseMs,
      (line, slot, back) => {
        line.strike.style.transformOrigin = back ? '100% 50%' : '0 50%'
        void play(line.strike, [{ scale: '0 1' }, { scale: '1 1' }], { duration: slot.ms, delay: slot.at, easing: 'linear' }, signal)
      },
      signal,
    )
  } else await sleep(250 * k + phase.eraseMs, signal)
  if (signal.aborted) return
  toWrite()
  const ink = await newInk(note, signal)
  clearLines(lines)
  const { gone } = await penOn(ink, fx.marker, { in: 0, write: phase.typeMs, out: 250 * k }, signal)
  await gone
}

/** The parts of a throw, in ms: the whole is stretched or squeezed to the job's length. */
const THROW = { crumple: 560, toss: 1400, drop: 2020, end: FIXED_MS.postit.remove }
/** The picture: one drawing per step, side by side, each 1.4 sheets wide. The last one is the ball. */
const BALL = { steps: [0, 0.16, 0.33, 0.5, 0.68, 0.86], wide: 1.4 }

/** Reads and unpacks the paper ball before it is first needed, in the middle of a throw. */
export function loadBall() {
  const img = new Image()
  img.src = ball
  void img.decode?.().catch(() => {})
}

/** The arc to the basket, never above the board's top edge, growing as it comes toward the room. */
function arc(from: Point, to: Point, boardH: number, h: number) {
  const top = { x: (from.x + to.x) / 2, y: Math.max(h * 0.6, Math.min(from.y, to.y) - 0.3 * boardH) }
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12
    const [a, b, c] = [(1 - t) ** 2, 2 * (1 - t) * t, t * t]
    return { t, x: a * from.x + b * top.x + c * to.x, y: a * from.y + b * top.y + c * to.y, scale: 1 + 0.19 * Math.sin(Math.PI * t) }
  })
}

/** Peeled off the board, crumpled into a ball and tossed into the basket. The crumpling is a picture, drawn beforehand. */
export async function throwPostIt(note: HTMLElement, phase: Phase, fx: Fx, signal: AbortSignal) {
  const { air, bin } = fx
  if (!air || !bin) return play(note, [{ opacity: 1 }, { opacity: 0 }], { duration: phase.ms * 0.8, easing: 'ease-in' }, signal)
  const at = (ms: number) => (ms / THROW.end) * phase.ms
  const [peeled, toss, drop, end] = [at(THROW.crumple), at(THROW.toss), at(THROW.drop), phase.ms]
  const r = remPx()
  const box = air.getBoundingClientRect()
  const inAir = (p: Point) => ({ x: p.x - box.left, y: p.y - box.top })
  const here = inAir(center(note))
  const hole = inAir(center(bin))
  const w = note.offsetWidth
  const h = note.offsetHeight
  const tilt = tiltOf(note)

  const fly = piece('dk-ball', air)
  undo(signal, () => fly.remove())
  const shade = piece('dk-ball__shadow', fly)
  shade.style.cssText = `width:${w * 0.5}px;height:${h * 0.4}px;left:${-w * 0.25}px;top:${-h * 0.2}px`
  const spin = piece('dk-ball__spin', fly)
  const cell = Math.round(w * BALL.wide)
  const frame = piece('dk-ball__frame', spin)
  frame.style.cssText = `width:${cell}px;height:${cell}px;left:${-cell / 2}px;top:${-cell / 2}px`
  const strip = piece('dk-ball__strip', frame)
  strip.style.cssText = `width:${cell * BALL.steps.length}px;height:${cell}px;background-image:url("${ball}")`

  // Peeled: the note itself lifts off the board.
  const lift = 0.07 * h
  const peel = { duration: peeled, easing: 'cubic-bezier(0.45, 0, 0.4, 1)' }
  void play(note, [{ translate: `${-w / 2}px ${-h / 2}px`, scale: '1' }, { translate: `${-w / 2}px ${-h / 2 - lift}px`, scale: '1.07' }], peel, signal)
  void play(note.querySelector('.dk-note__paper'), lean([0], [30, 0.55], [16]), peel, signal)
  void play(note.querySelector('.dk-note__shadow'), [{ opacity: 1, translate: `0px ${0.22 * r}px` }, { opacity: 0.5, translate: `${0.5 * r}px ${1.2 * r}px` }], peel, signal)
  // Then the ball takes over, already drawn (barely there until now) at the same place and size, a drawing at a time.
  void play(fly, [{ opacity: 0.01 }, { opacity: 1 }], { duration: 1, delay: peeled, easing: 'steps(1, end)' }, signal)
  void play(note, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: peeled, easing: 'steps(1, end)' }, signal)
  const last = `${-cell * (BALL.steps.length - 1)}px 0px`
  void play(
    strip,
    [...BALL.steps.map((offset, i) => ({ translate: `${-cell * i}px 0px`, offset, easing: 'steps(1, end)' })), { translate: last, offset: 1 }],
    { duration: toss - peeled, delay: peeled, easing: 'linear' },
    signal,
  )
  // Tossed in an arc, down into the basket, and gone.
  const held = { x: here.x, y: here.y - lift }
  const whole = { duration: end, easing: 'linear' }
  const spot = (p: Point, size: number) => ({ translate: `${p.x}px ${p.y}px`, scale: String(size) })
  const inside = drop + (end - drop) * 0.78
  void play(
    fly,
    [
      { ...spot(held, 1), offset: 0 },
      ...arc(held, hole, box.height, h).map((p) => ({ ...spot(p, p.scale), offset: (toss + (drop - toss) * p.t) / end })),
      { ...spot(hole, 0.62), offset: inside / end },
      { ...spot(hole, 0.62), offset: 1 },
    ],
    whole,
    signal,
  )
  void play(spin, [{ rotate: tilt, offset: 0 }, { rotate: tilt, offset: toss / end }, { rotate: '470deg', offset: drop / end }, { rotate: '560deg', offset: 1 }], whole, signal)
  void play(spin, [{ opacity: 1 }, { opacity: 0 }], { duration: end - inside, delay: inside, easing: 'linear' }, signal)
  void play(shade, [{ opacity: 0.55, translate: `${0.5 * r}px ${1.1 * r}px` }, { opacity: 0, translate: `${1.6 * r}px ${3 * r}px` }], { duration: (drop - toss) * 0.5, delay: toss, easing: 'linear' }, signal)
  const hit = drop + (end - drop) * 0.7
  const shake = (x: number, y: number, turn: number, offset: number) => ({ translate: `${x * r}px ${y * r}px`, rotate: `${turn}deg`, offset })
  borrow(bin, signal)
  void play(bin, [shake(0, 0, 0, 0), shake(0.08, 0.06, 1.2, 0.3), shake(-0.05, -0.03, -0.6, 0.6), shake(0, 0, 0, 1)], { duration: Math.min(320, end - hit), delay: hit, fill: 'none' }, signal)
  await sleep(end, signal)
}

/* ---------- notebook ---------- */

/** The pencil writes a new paragraph. */
export async function writeLine(para: HTMLElement, phase: Phase, fx: Fx, signal: AbortSignal) {
  const k = scale(phase, true)
  const { gone } = await penOn(para.querySelector<HTMLElement>('.dk-ink'), fx.pencil, { in: 350 * k, write: phase.typeMs, out: 350 * k }, signal)
  await gone
}

/** The eraser goes over every line and the words go behind it; a faint trace of them stays. */
async function rub(para: HTMLElement, phase: Phase, fx: Fx, signal: AbortSignal) {
  const k = scale(phase, true)
  const lines = linesOf(para.querySelector<HTMLElement>('.dk-ink'), 'shown', signal)
  if (lines.length > 0) {
    await toolIn(fx.eraser, startOf(lines), 350 * k, signal)
    const tip = await scrub(lines, fx.eraser, phase.eraseMs, (line, slot, back) => wipe(line, slot, false, back, signal), signal)
    void toolOut(fx.eraser, tip, 300 * k, signal)
  } else await sleep(350 * k + phase.eraseMs, signal)
  await sleep(400 * k, signal)
  return { k, lines }
}

/** Rubbed out, then the pencil writes the new words over the ghost of the old ones. */
export async function rewriteLine(para: HTMLElement, phase: Phase, fx: Fx, toWrite: () => void, signal: AbortSignal) {
  const { k, lines } = await rub(para, phase, fx, signal)
  if (signal.aborted) return
  toWrite()
  const ink = await newInk(para, signal)
  clearLines(lines)
  const { gone } = await penOn(ink, fx.pencil, { in: 250 * k, write: phase.typeMs, out: 300 * k }, signal)
  await gone
}

/** Rubbed out; then the lines below slide up over the gap. The page is laid out again once, when the paragraph goes. */
export async function eraseLine(para: HTMLElement, phase: Phase, fx: Fx, signal: AbortSignal) {
  const { k } = await rub(para, phase, fx, signal)
  if (signal.aborted) return
  const gap = para.offsetHeight + (parseFloat(getComputedStyle(para).marginBottom) || 0)
  const how = { duration: 420 * k, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }
  for (let next = para.nextElementSibling; next; next = next.nextElementSibling) {
    borrow(next, signal)
    void play(next, [{ translate: '0px 0px' }, { translate: `0px ${-gap}px` }], how, signal)
  }
  await play(para, [{ opacity: 1 }, { opacity: 0 }], { ...how, duration: how.duration * 0.6 }, signal)
}

/* ---------- sound ---------- */

export type CueAt = { at: number; cue: 'marker' | 'pencil' | 'paper' | 'crumple' | 'toss' | 'rub'; seconds?: number }

/** When each cue sounds, in ms from the start of the job, matching the choreography above. */
export function cues(phase: Phase, book: boolean): CueAt[] {
  const k = scale(phase, book)
  const pen = (at: number): CueAt => ({ at, cue: book ? 'pencil' : 'marker', seconds: phase.typeMs / 1000 })
  if (book) {
    if (phase.kind === 'add') return [pen(350 * k)]
    const rubbing: CueAt = { at: 350 * k, cue: 'rub', seconds: phase.eraseMs / 1000 }
    if (phase.kind === 'remove') return [rubbing]
    return [rubbing, pen((350 + 400 + 250) * k + phase.eraseMs + RENDER_MS)]
  }
  if (phase.kind === 'add') return [pen(660 * k), { at: (660 + 320 + 600) * k + phase.typeMs, cue: 'paper' }]
  if (phase.kind === 'edit') return [{ at: 400 * k, cue: 'marker', seconds: phase.eraseMs / 1000 }, pen(400 * k + phase.eraseMs + RENDER_MS)]
  const at = (ms: number) => (ms / THROW.end) * phase.ms
  return [{ at: 0, cue: 'paper' }, { at: at(THROW.crumple), cue: 'crumple' }, { at: at(THROW.toss), cue: 'toss' }]
}
