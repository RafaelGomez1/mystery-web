import { brushOff, clearTray, frames, handwrite, hideTool, play, rubOut, settle, sleep, startOf, toolIn, toolOut } from './motion'
import { FIXED_MS, type Phase } from './noteStage'
import { createPaper, PAPER_MS } from './paper'
import { paintSheet, PaperCanvas } from './paperCanvas'

/**
 * The choreography of each note job, as one async function per kind. Every step is timed from the job's Phase so
 * the whole thing ends with the job (and halves with it under a backlog). The sound cues are scheduled from the
 * same numbers (`cues`), so what is heard matches what is seen.
 */

export type Fx = {
  layer: HTMLDivElement | null
  canvas: HTMLCanvasElement | null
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

const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
const center = (el: Element) => {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}
/** A frame for React to draw the next step's words before the pen starts on them. */
const RENDER_MS = 30

/* ---------- post-it ---------- */

/** Written on the pad in the board's corner, peeled off, carried to its place and stuck down. */
export async function stickPostIt(note: HTMLElement, phase: Phase, fx: Fx, signal: AbortSignal) {
  const k = scale(phase, false)
  const paper = note.querySelector<HTMLElement>('.dk-note__paper')
  const shadow = note.querySelector<HTMLElement>('.dk-note__shadow')
  const ink = note.querySelector<HTMLElement>('.dk-ink')
  const pad = document.createElement('div')
  pad.className = 'dk-pad'
  pad.setAttribute('aria-hidden', 'true')
  pad.innerHTML = '<i></i><i></i><i></i>'
  fx.layer?.append(pad)
  try {
    const from = center(pad)
    const to = center(note)
    const dx = from.x - to.x
    const dy = from.y - to.y
    const off = 14 * rem()
    const held = { translate: `calc(-50% + ${dx}px) calc(-50% + ${dy}px)`, rotate: '-5deg', scale: '1.12' }
    const rot = getComputedStyle(note).getPropertyValue('--rot') || '0deg'
    void play(paper, [{ '--curl': '0deg' }, { '--curl': '0deg' }], { duration: 1 }, signal)
    void play(shadow, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 }, signal)

    // 1. The pad comes in from the bottom edge, the top sheet already on it.
    void play(pad, [{ translate: `-50% calc(-50% + ${off}px)` }, { translate: '-50% -50%' }], { duration: 400 * k }, signal)
    await play(note, [{ ...held, translate: `calc(-50% + ${dx}px) calc(-50% + ${dy + off}px)` }, held], { duration: 400 * k }, signal)
    // 2. The marker writes it.
    const start = startOf(ink)
    if (start) await toolIn(fx.marker, start.x, start.y, 260 * k, signal)
    else await sleep(260 * k, signal)
    await handwrite(ink, fx.marker, phase.typeMs, signal)
    // 3. Peeled: the bottom edge comes up first, the glue strip lets go last.
    void toolOut(fx.marker, 260 * k, signal)
    void play(shadow, [{ opacity: 0, translate: '0 0.2rem', filter: 'blur(0.3rem)' }, { opacity: 0.5, translate: '0.5rem 1.1rem', filter: 'blur(0.7rem)' }], { duration: 320 * k, easing: 'ease-in' }, signal)
    await play(paper, [{ '--curl': '0deg' }, { '--curl': '34deg' }], { duration: 320 * k, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' }, signal)
    // 4. Carried to its place, relaxing in the air; the pad goes back down.
    void play(pad, [{ translate: '-50% -50%' }, { translate: `-50% calc(-50% + ${off}px)` }], { duration: 480 * k, delay: 100 * k, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }, signal)
    const near = { translate: '-50% -50%', rotate: rot, scale: '1.04' }
    const mid = { translate: `calc(-50% + ${dx * 0.45}px) calc(-50% + ${dy * 0.45 - 2.2 * rem()}px)`, scale: '1.1', offset: 0.5 }
    void play(paper, [{ '--curl': '34deg' }, { '--curl': '16deg' }, { '--curl': '12deg' }], { duration: 600 * k, easing: 'ease-out' }, signal)
    void play(
      shadow,
      [
        { opacity: 0.5, translate: '0.5rem 1.1rem', filter: 'blur(0.7rem)' },
        { opacity: 0.45, translate: '1rem 2rem', filter: 'blur(1rem)', offset: 0.5 },
        { opacity: 0.7, translate: '0.4rem 0.8rem', filter: 'blur(0.55rem)' },
      ],
      { duration: 600 * k, easing: 'ease-in-out' },
      signal,
    )
    await play(note, [held, mid, near], { duration: 600 * k, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }, signal)
    // 5. Stuck: the strip is pressed flat, the free edge flutters and settles into its curl.
    void play(note.querySelector('.dk-note__smooth'), [{ opacity: 0, translate: '-100% 0' }, { opacity: 1, offset: 0.3 }, { opacity: 0, translate: '230% 0' }], { duration: 280 * k, easing: 'ease-out' }, signal)
    void play(note, [near, { ...near, scale: '0.992' }, { ...near, scale: '1' }], { duration: 240 * k, easing: 'ease-out' }, signal)
    void play(shadow, [{ opacity: 0.7, translate: '0.4rem 0.8rem', filter: 'blur(0.55rem)' }, { opacity: 1, translate: '0 0.22rem', filter: 'blur(0.32rem)' }], { duration: 280 * k, easing: 'ease-out' }, signal)
    await play(
      paper,
      [{ '--curl': '12deg' }, { '--curl': '-1deg', offset: 0.3 }, { '--curl': '7deg', offset: 0.6 }, { '--curl': '3deg', offset: 0.82 }, { '--curl': '4deg' }],
      { duration: 620 * k, easing: 'ease-out' },
      signal,
    )
  } finally {
    pad.remove()
  }
}

/** Lifted a little, the old words scribbled over with the marker, then the new ones written. */
export async function rewritePostIt(note: HTMLElement, phase: Phase, fx: Fx, toWrite: () => void, signal: AbortSignal) {
  const k = scale(phase, false)
  const shadow = note.querySelector<HTMLElement>('.dk-note__shadow')
  void play(note, [{ scale: '1' }, { scale: '1.04', offset: 0.1 }, { scale: '1.04', offset: 0.9 }, { scale: '1' }], { duration: phase.ms, easing: 'ease-out' }, signal)
  void play(shadow, [{ translate: '0 0.22rem' }, { translate: '0.3rem 0.7rem', offset: 0.1 }, { translate: '0.3rem 0.7rem', offset: 0.9 }, { translate: '0 0.22rem' }], { duration: phase.ms }, signal)
  await sleep(150 * k, signal)
  const old = note.querySelector<HTMLElement>('.dk-ink')
  const start = startOf(old)
  if (start) await toolIn(fx.marker, start.x, start.y, 250 * k, signal)
  else await sleep(250 * k, signal)
  await rubOut(old, fx.marker, null, phase.eraseMs, signal, false)
  toWrite()
  await sleep(RENDER_MS, signal)
  await handwrite(note.querySelector('.dk-ink'), fx.marker, phase.typeMs, signal)
  await toolOut(fx.marker, 250 * k, signal)
}

/** Peeled off the board, crumpled into a ball and tossed into the basket, drawn on the board's canvas. */
export async function throwPostIt(note: HTMLElement, phase: Phase, fx: Fx, seed: number, signal: AbortSignal) {
  const sheet = note.querySelector<HTMLElement>('.dk-note__paper')
  const text = note.querySelector<HTMLElement>('.dk-note__text')
  const { canvas, bin } = fx
  const quiet = () => play(note, [{ opacity: 1 }, { opacity: 0 }], { duration: phase.ms * 0.8, easing: 'ease-in' }, signal)
  if (!sheet || !canvas || !bin) return quiet()
  const res = Math.min(3, (window.devicePixelRatio || 1) * 1.5)
  const front = paintSheet(sheet, text, res, true)
  const back = paintSheet(sheet, null, res, false)
  const box = canvas.getBoundingClientRect()
  const spot = center(note)
  const hole = center(bin)
  const tilt = (parseFloat(getComputedStyle(note).getPropertyValue('--rot')) || 0) * (Math.PI / 180)
  const paper = createPaper({
    w: sheet.offsetWidth,
    h: sheet.offsetHeight,
    cx: spot.x - box.left,
    cy: spot.y - box.top,
    tilt,
    binX: hole.x - box.left,
    binY: hole.y - box.top,
    boardH: box.height,
    seed,
  })
  const ren = front && back ? PaperCanvas.create(canvas, front, back, paper.uv) : null
  if (!ren) return quiet()
  ren.draw(paper.at(0), 0)
  note.style.visibility = 'hidden'
  let landed = false
  try {
    await frames(phase.ms, signal, (t) => {
      const f = paper.at(t * PAPER_MS)
      bin.classList.toggle('is-over', f.part === 'drop')
      if (f.drop > 0.78 && !landed) {
        landed = true
        void play(bin, [{ translate: '0 0', rotate: '0deg' }, { translate: '0.08rem 0.06rem', rotate: '1.2deg', offset: 0.3 }, { translate: '-0.05rem -0.03rem', rotate: '-0.6deg', offset: 0.6 }, { translate: '0 0', rotate: '0deg' }], { duration: 320, fill: 'none' }, signal)
      }
      ren.draw(f, 0.55 * Math.min(1, f.drop * 1.3))
    })
  } finally {
    ren.clear()
    bin.classList.remove('is-over')
  }
}

/* ---------- notebook ---------- */

/** The pencil writes a new paragraph. */
export async function writeLine(para: HTMLElement, phase: Phase, fx: Fx, signal: AbortSignal) {
  const k = scale(phase, true)
  const ink = para.querySelector<HTMLElement>('.dk-ink')
  const start = startOf(ink)
  if (start) await toolIn(fx.pencil, start.x, start.y, 350 * k, signal)
  else await sleep(350 * k, signal)
  await handwrite(ink, fx.pencil, phase.typeMs, signal)
  await toolOut(fx.pencil, 350 * k, signal)
}

/** The eraser rubs the paragraph out and the crumbs are brushed off. */
async function rub(para: HTMLElement, phase: Phase, fx: Fx, tray: HTMLElement | null, signal: AbortSignal) {
  const k = scale(phase, true)
  const ink = para.querySelector<HTMLElement>('.dk-ink')
  const start = startOf(ink)
  if (start) await toolIn(fx.eraser, start.x, start.y, 350 * k, signal)
  else await sleep(350 * k, signal)
  await rubOut(ink, fx.eraser, tray, phase.eraseMs, signal)
  void toolOut(fx.eraser, 300 * k, signal)
  await brushOff(tray, 400 * k, signal)
  return k
}

/** Rubbed out, then the pencil writes the new words over the ghost of the old ones. */
export async function rewriteLine(para: HTMLElement, phase: Phase, fx: Fx, tray: HTMLElement | null, toWrite: () => void, signal: AbortSignal) {
  const k = await rub(para, phase, fx, tray, signal)
  toWrite()
  await sleep(RENDER_MS, signal)
  const ink = para.querySelector<HTMLElement>('.dk-ink--unwritten') ?? para.querySelector<HTMLElement>('.dk-ink')
  const start = startOf(ink)
  if (start) await toolIn(fx.pencil, start.x, start.y, 250 * k, signal)
  else await sleep(250 * k, signal)
  await handwrite(ink, fx.pencil, phase.typeMs, signal)
  await toolOut(fx.pencil, 300 * k, signal)
  clearTray(tray, 4000)
}

/** Rubbed out; then the lines below close the gap (the collapse itself is CSS, timed by `--collapse`). */
export async function eraseLine(para: HTMLElement, phase: Phase, fx: Fx, tray: HTMLElement | null, toCollapse: () => void, signal: AbortSignal) {
  await rub(para, phase, fx, tray, signal)
  clearTray(tray, 300)
  toCollapse()
}

/** Puts everything back the way React drew it: used when a job ends or is cut short. */
export function cleanUp(el: HTMLElement | null, fx: Fx, tray?: HTMLElement | null) {
  settle(el)
  if (el) {
    el.style.visibility = ''
    for (const ch of el.querySelectorAll<HTMLElement>('.dk-ch')) ch.style.opacity = ''
  }
  for (const tool of [fx.marker, fx.pencil, fx.eraser]) hideTool(tool)
  fx.layer?.replaceChildren()
  if (tray) clearTray(tray, 0)
}

/* ---------- sound ---------- */

export type CueAt = { at: number; cue: 'pen' | 'paper' | 'crumple' | 'toss' | 'rub'; seconds?: number }

/** When each cue sounds, in ms from the start of the job, matching the choreography above. */
export function cues(phase: Phase, book: boolean): CueAt[] {
  const k = scale(phase, book)
  const pen = (at: number): CueAt => ({ at, cue: 'pen', seconds: phase.typeMs / 1000 })
  if (book) {
    if (phase.kind === 'add') return [pen(350 * k)]
    const rubbing: CueAt = { at: 350 * k, cue: 'rub', seconds: phase.eraseMs / 1000 }
    if (phase.kind === 'remove') return [rubbing]
    return [rubbing, pen((350 + 400 + 250) * k + phase.eraseMs + RENDER_MS)]
  }
  if (phase.kind === 'add') return [pen(660 * k), { at: (660 + 320 + 600) * k + phase.typeMs, cue: 'paper' }]
  if (phase.kind === 'edit') return [{ at: 400 * k, cue: 'pen', seconds: phase.eraseMs / 1000 }, pen(400 * k + phase.eraseMs + RENDER_MS)]
  const at = (part: number) => (part / PAPER_MS) * phase.ms
  return [{ at: 0, cue: 'paper' }, { at: at(680), cue: 'crumple' }, { at: at(1400), cue: 'toss' }]
}

