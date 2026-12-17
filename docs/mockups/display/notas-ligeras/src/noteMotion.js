import * as today from '../../../../../src/display/noteMotion'
import { brushOff, clearTray, handwrite, play, rubOut, sleep, startOf, toolIn, toolOut } from '../../../../../src/display/motion'
import { FIXED_MS } from '../../../../../src/display/noteStage'
import { PAPER_MS } from '../../../../../src/display/paper'
import { now } from './look'

/**
 * The light note animations. Everything is measured and worked out once, before anything moves; from there on only
 * layers slide, turn, grow or fade, which the TV does without drawing them again. No percentages in a move: a browser
 * that has to look up a box's size for it goes back to drawing every frame itself.
 * The steps last what they last in src/display/noteMotion.ts, so the sounds are the same (`cues`).
 */

const isToday = () => now.look.tirar === 'hoy'
const k4 = (phase, book) => Math.max(0, phase.ms - phase.typeMs - phase.eraseMs) / FIXED_MS[book ? 'book' : 'postit'][phase.kind]
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
const center = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
const make = (className, parent) => { const el = document.createElement('span'); el.className = className; parent.append(el); return el }
/** What a job put on the page or moved, to take back when it ends or is cut short. */
const extras = new Set()
const moved = new Set()
const add = (el) => (extras.add(el), el)

/* ---------- Words, a line at a time ---------- */

/** A copy of the words as whole lines, each in a window that can be slid open or shut. Reads the page once. */
function linesOf(ink, { ghost = false, words = true } = {}) {
  const host = ink?.parentElement
  if (!host) return []
  const rows = new Map()
  for (const el of ink.querySelectorAll('.dk-w')) {
    const word = { text: el.textContent, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }
    rows.set(word.y, [...(rows.get(word.y) ?? []), word])
  }
  const tall = host.clientHeight
  const pad = parseFloat(getComputedStyle(host).fontSize) * 0.35
  const layer = add(document.createElement('span'))
  layer.className = 'li-ink'
  layer.setAttribute('aria-hidden', 'true')
  const lines = [...rows.values()].filter((row) => row[0].y < tall - 2).map((row) => {
    const last = row[row.length - 1]
    const x = row[0].x - pad, w = last.x + last.w - row[0].x + pad * 2, h = row[0].h
    const text = row.map((word) => word.text).join(' ')
    const box = make('li-line', layer)
    box.style.cssText = `left:${x}px;top:${row[0].y}px;width:${w}px;height:${h}px;line-height:${h}px;--pad:${pad}px`
    if (ghost) make('li-ghost', box).textContent = text
    const line = { w, h, box, from: make('li-end', box), to: make('li-end li-end--right', box) }
    if (words) {
      line.win = make('li-win', box)
      line.txt = make('li-txt', line.win)
      line.txt.textContent = text
    } else line.strike = make('li-strike', box)
    return line
  })
  host.append(layer)
  if (words) ink.style.visibility = 'hidden'
  return lines
}

/** Where each line starts and ends on the screen, however its note is turned. */
const pathOf = (lines) => lines.map((l) => {
  const a = l.from.getBoundingClientRect(), b = l.to.getBoundingClientRect()
  return { a: { x: a.left, y: a.top }, b: { x: b.left, y: b.top } }
})

/** When each line is swept, in ms: by its length, with a short hop to the next one. */
function schedule(lines, ms, hop) {
  const gap = Math.min(hop, ms * 0.08)
  const unit = (ms - gap * (lines.length - 1)) / lines.reduce((sum, l) => sum + l.w, 0)
  let t = 0
  return lines.map((l) => { const at = t; const ms = l.w * unit; t += ms + gap; return { at, ms } })
}

/** The window slides over a line while its words stay where they are. `open`: they appear. `back`: right to left. */
function wipe(line, { at, ms }, open, back, signal) {
  const far = line.w * (back ? -1 : 1)
  const [a, b] = open ? [-far, 0] : [0, far]
  const how = { duration: ms, delay: at, easing: 'linear' }
  void play(line.win, [{ translate: `${a}px 0px` }, { translate: `${b}px 0px` }], how, signal)
  void play(line.txt, [{ translate: `${-a}px 0px` }, { translate: `${-b}px 0px` }], how, signal)
}

/* ---------- Tools ---------- */

/** Moves a tool's tip along screen points, each with its time: one animation, worked out before it starts. */
function ride(tool, points, ms, signal, easing = 'linear') {
  if (!tool) return sleep(ms, signal)
  const box = tool.parentElement.getBoundingClientRect()
  moved.add(tool)
  return play(tool, points.map((p) => ({ translate: `${p.x - box.left}px ${p.y - box.top}px`, opacity: p.o ?? 1, offset: Math.min(1, Math.max(0, p.t / ms)) })), { duration: ms, easing }, signal)
}
function come(tool, p, ms, signal) {
  const r = rem()
  return ride(tool, [{ x: p.x + 12 * r, y: p.y + 4.6 * r, o: 0, t: 0 }, { x: p.x + 4 * r, y: p.y + 1.5 * r, o: 1, t: ms * 0.4 }, { ...p, t: ms }], ms, signal, 'cubic-bezier(0.22, 1, 0.36, 1)')
}
function leave(tool, p, ms, signal) {
  const r = rem()
  return ride(tool, [{ ...p, t: 0 }, { x: p.x + 11 * r, y: p.y - 4.4 * r, o: 0, t: ms }], ms, signal, 'cubic-bezier(0.5, 0, 0.75, 0)')
}

/** The pen goes along every line, up and down as a hand writes; the words come out behind it. */
async function write(lines, tool, ms, signal) {
  const path = pathOf(lines), times = schedule(lines, ms, 130), r = rem(), points = []
  lines.forEach((line, i) => {
    const { a, b } = path[i], { at, ms: len } = times[i], n = Math.max(4, Math.round(line.w / (0.42 * r)))
    if (i) points.push({ x: (path[i - 1].b.x + a.x) / 2, y: (path[i - 1].b.y + a.y) / 2 - 0.5 * r, t: (at + times[i - 1].at + times[i - 1].ms) / 2 })
    for (let j = 0; j <= n; j++) {
      const q = j / n
      points.push({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q + (j % 2 ? -0.16 : 0.1) * r * (j % 3 ? 1 : 0.5), t: at + len * q })
    }
    wipe(line, times[i], true, false, signal)
  })
  await ride(tool, points, ms, signal)
  return path[path.length - 1].b
}

/** Back and forth along every line, down the note like a snake. `each` does what the sweep leaves behind. */
async function scrub(lines, tool, ms, each, signal) {
  const path = pathOf(lines), times = schedule(lines, ms, 60), r = rem(), points = []
  let last = path[0].a
  lines.forEach((line, i) => {
    const back = i % 2 === 1, { at, ms: len } = times[i]
    const [a, b] = back ? [path[i].b, path[i].a] : [path[i].a, path[i].b]
    const n = Math.max(3, Math.round(len / 70))
    for (let j = 0; j <= n; j++) {
      const q = j / n, swing = j === 0 || j === n ? 0 : (j % 2 ? 0.75 : -0.75) * r
      last = { x: a.x + (b.x - a.x) * q + swing, y: a.y + (b.y - a.y) * q + (j % 2 ? -0.12 : 0.12) * r }
      points.push({ ...last, t: at + len * q })
    }
    each(line, times[i], back)
  })
  await ride(tool, points, ms, signal)
  return last
}

/** React draws the new words when it can: a busy TV needs more than a frame. */
async function newInk(root, signal) {
  for (let i = 0; i < 12 && !signal.aborted; i++) {
    await sleep(i ? 25 : 30, signal)
    const ink = root.querySelector('.dk-ink--unwritten')
    if (ink) return ink
  }
  return null
}

/** The tool comes, writes the words of `ink` and leaves (`out` ms; not waited for when `free`). */
async function penOn(ink, tool, inMs, ms, outMs, signal, free) {
  let leaving
  if (now.look.texto === 'hoy') {
    const start = startOf(ink)
    if (start) await toolIn(tool, start.x, start.y, inMs, signal)
    await handwrite(ink, tool, ms, signal)
    leaving = toolOut(tool, outMs, signal)
  } else {
    const lines = linesOf(ink)
    for (const l of lines) { l.win.style.translate = `${-l.w}px 0px`; l.txt.style.translate = `${l.w}px 0px` }
    if (!lines.length) return sleep(inMs + ms + outMs, signal)
    await come(tool, pathOf(lines)[0].a, inMs, signal)
    const end = await write(lines, tool, ms, signal)
    leaving = leave(tool, end, outMs, signal)
  }
  if (!free) await leaving
}

/* ---------- Post-its ---------- */

/** The sheet leaning away by so many degrees: flat paper, only shorter. */
const lean = (degrees) => (now.look.papel === 'hoy' ? degrees.map(([d, offset]) => ({ '--curl': `${d}deg`, offset })) : degrees.map(([d, offset]) => ({ scale: `1 ${1 - 0.0052 * d}`, offset })))

export async function stickPostIt(note, phase, fx, signal) {
  if (isToday()) return today.stickPostIt(note, phase, fx, signal)
  const k = k4(phase, false), r = rem()
  const paper = note.querySelector('.dk-note__paper'), shadow = note.querySelector('.dk-note__shadow')
  const pad = add(document.createElement('div'))
  pad.className = 'dk-pad'
  pad.innerHTML = '<i></i><i></i><i></i>'
  fx.layer.append(pad)
  const from = center(pad), to = center(note), dx = from.x - to.x, dy = from.y - to.y, off = 14 * r
  const w = -note.offsetWidth / 2, h = -note.offsetHeight / 2, pw = -pad.offsetWidth / 2, ph = -pad.offsetHeight / 2
  const at = (x, y) => `${w + x}px ${h + y}px`, padAt = (y) => `${pw}px ${ph + y}px`
  const rot = getComputedStyle(note).getPropertyValue('--rot') || '0deg'
  const held = { translate: at(dx, dy), rotate: '-5deg', scale: '1.12' }, near = { translate: at(0, 0), rotate: rot, scale: '1.04' }
  shadow.style.opacity = '0'
  void play(paper, lean([[0], [0]]), { duration: 1 }, signal)
  // 1. The pad comes in, the top sheet already on it.
  void play(pad, [{ translate: padAt(off) }, { translate: padAt(0) }], { duration: 400 * k }, signal)
  await play(note, [{ ...held, translate: at(dx, dy + off) }, held], { duration: 400 * k }, signal)
  // 2. The marker writes it.
  await penOn(note.querySelector('.dk-ink'), fx.marker, 260 * k, phase.typeMs, 260 * k, signal, true)
  // 3. Peeled.
  void play(shadow, [{ opacity: 0, translate: `0px ${0.2 * r}px` }, { opacity: 0.5, translate: `${0.5 * r}px ${1.1 * r}px` }], { duration: 320 * k, easing: 'ease-in' }, signal)
  await play(paper, lean([[0], [34]]), { duration: 320 * k, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' }, signal)
  // 4. Carried to its place; the pad goes back down.
  void play(pad, [{ translate: padAt(0) }, { translate: padAt(off) }], { duration: 480 * k, delay: 100 * k, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }, signal)
  void play(paper, lean([[34], [16], [12]]), { duration: 600 * k, easing: 'ease-out' }, signal)
  void play(shadow, [{ opacity: 0.5, translate: `${0.5 * r}px ${1.1 * r}px` }, { opacity: 0.45, translate: `${r}px ${2 * r}px`, offset: 0.5 }, { opacity: 0.7, translate: `${0.4 * r}px ${0.8 * r}px` }], { duration: 600 * k, easing: 'ease-in-out' }, signal)
  await play(note, [held, { translate: at(dx * 0.45, dy * 0.45 - 2.2 * r), scale: '1.1', offset: 0.5 }, near], { duration: 600 * k, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }, signal)
  // 5. Stuck down: pressed flat, and the free edge settles.
  void play(note, [near, { ...near, scale: '0.992' }, { ...near, scale: '1' }], { duration: 240 * k, easing: 'ease-out' }, signal)
  void play(shadow, [{ opacity: 0.7, translate: `${0.4 * r}px ${0.8 * r}px` }, { opacity: 1, translate: `0px ${0.22 * r}px` }], { duration: 280 * k, easing: 'ease-out' }, signal)
  await play(paper, lean([[12], [-1, 0.3], [7, 0.6], [now.look.papel === 'hoy' ? 4 : 0]]), { duration: 620 * k, easing: 'ease-out' }, signal)
}

export async function rewritePostIt(note, phase, fx, toWrite, signal) {
  if (isToday()) return today.rewritePostIt(note, phase, fx, toWrite, signal)
  const k = k4(phase, false), r = rem()
  const shadow = note.querySelector('.dk-note__shadow')
  const old = note.querySelector('.dk-ink')
  const letters = now.look.texto === 'hoy'
  const lines = letters ? [] : linesOf(old, { words: false })
  void play(note, [{ scale: '1' }, { scale: '1.04', offset: 0.1 }, { scale: '1.04', offset: 0.9 }, { scale: '1' }], { duration: phase.ms, easing: 'ease-out' }, signal)
  void play(shadow, [{ translate: `0px ${0.22 * r}px` }, { translate: `${0.3 * r}px ${0.7 * r}px`, offset: 0.1 }, { translate: `${0.3 * r}px ${0.7 * r}px`, offset: 0.9 }, { translate: `0px ${0.22 * r}px` }], { duration: phase.ms }, signal)
  await sleep(150 * k, signal)
  if (letters) {
    const start = startOf(old)
    if (start) await toolIn(fx.marker, start.x, start.y, 250 * k, signal)
    await rubOut(old, fx.marker, null, phase.eraseMs, signal, false)
    toWrite()
    await handwrite(await newInk(note, signal), fx.marker, phase.typeMs, signal)
    return toolOut(fx.marker, 250 * k, signal)
  }
  if (!lines.length) return toWrite()
  await come(fx.marker, pathOf(lines)[0].a, 250 * k, signal)
  // Each line is struck through behind the marker.
  const tip = await scrub(lines, fx.marker, phase.eraseMs, (line, t, back) => {
    line.strike.style.transformOrigin = back ? '100% 50%' : '0 50%'
    void play(line.strike, [{ scale: '0 1' }, { scale: '1 1' }], { duration: t.ms, delay: t.at, easing: 'linear' }, signal)
  }, signal)
  toWrite()
  const ink = await newInk(note, signal)
  if (signal.aborted || !ink) return
  clean(lines)
  await writeAfter(ink, fx.marker, tip, 0, phase.typeMs, 250 * k, signal)
}

const clean = (lines) => { const layer = lines[0]?.box.parentElement; extras.delete(layer); layer?.remove() }

/** The tool is already there: it goes to the first word and writes. */
async function writeAfter(ink, tool, tip, goMs, ms, outMs, signal) {
  const lines = linesOf(ink)
  if (!lines.length) return
  for (const l of lines) { l.win.style.translate = `${-l.w}px 0px`; l.txt.style.translate = `${l.w}px 0px` }
  if (goMs) await (tip ? ride(tool, [{ ...tip, t: 0 }, { ...pathOf(lines)[0].a, t: goMs }], goMs, signal) : come(tool, pathOf(lines)[0].a, goMs, signal))
  const end = await write(lines, tool, ms, signal)
  await leave(tool, end, outMs, signal)
}

/** The arc to the basket and the fall into it, as points with their time (0 to 1). */
function arc(from, hole, boardH, h) {
  const top = { x: (from.x + hole.x) / 2, y: Math.max(h * 0.6, Math.min(from.y, hole.y) - 0.3 * boardH) }
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t
    return { t, x: a * from.x + b * top.x + c * hole.x, y: a * from.y + b * top.y + c * hole.y, s: 1 + 0.19 * Math.sin(Math.PI * t) }
  })
}

export async function throwPostIt(note, phase, fx, seed, signal) {
  if (isToday()) return today.throwPostIt(note, phase, fx, seed, signal)
  const ball = now.look.tirar === 'bola', D = phase.ms, part = (ms) => (ms / PAPER_MS) * D
  // The ball: peeled, crumpled, tossed, dropped. The flat sheet: peeled, tossed, dropped.
  const [peeled, toss, drop] = ball ? [part(560), part(1400), part(2020)] : [D * 0.3, D * 0.3, D * 0.78]
  const board = fx.layer.parentElement, box = fx.layer.getBoundingClientRect()
  const spot = center(note), hole = center(fx.bin), w = note.offsetWidth, h = note.offsetHeight
  const here = { x: spot.x - box.left, y: spot.y - box.top }, bin = { x: hole.x - box.left, y: hole.y - box.top }
  const rot = getComputedStyle(note).getPropertyValue('--rot') || '0deg'
  const linear = { duration: D, easing: 'linear' }
  const fly = add(document.createElement('div'))
  fly.className = 'li-fly'
  fly.setAttribute('aria-hidden', 'true')
  const shade = make('li-shade', fly)
  const spin = make('li-spin', fly)
  if (ball) {
    const cell = Math.round(w * 1.4), steps = 6
    const roll = make('li-roll', make('li-cell', spin))
    roll.parentElement.style.cssText = `width:${cell}px;height:${cell}px;left:${-cell / 2}px;top:${-cell / 2}px`
    roll.style.cssText = `width:${cell * steps}px;height:${cell}px`
    // One drawing at a time; the last one is the ball.
    const at = [0, 0.16, 0.33, 0.5, 0.68, 0.86]
    void play(roll, [...at.map((t, i) => ({ translate: `${-cell * i}px 0px`, offset: t, easing: 'steps(1, end)' })), { translate: `${-cell * 5}px 0px`, offset: 1 }], { duration: toss - peeled, delay: peeled, easing: 'linear' }, signal)
  } else {
    const copy = note.cloneNode(true)
    copy.className = 'dk-note li-copy'
    copy.style.cssText = `left:${-w / 2}px;top:${-h / 2}px;width:${w}px`
    spin.append(copy)
  }
  shade.style.cssText = `width:${w * 0.5}px;height:${h * 0.4}px;left:${-w * 0.25}px;top:${-h * 0.2}px`
  board.append(fly)
  // Peeled: the note itself lifts off the board.
  const paper = note.querySelector('.dk-note__paper'), shadow = note.querySelector('.dk-note__shadow'), r = rem()
  const held = { x: here.x, y: here.y - 0.07 * h }
  const peel = { duration: peeled, easing: 'cubic-bezier(0.45, 0, 0.4, 1)' }
  void play(note, [{ translate: `${-w / 2}px ${-h / 2}px`, scale: '1' }, { translate: `${-w / 2}px ${-h / 2 - 0.07 * h}px`, scale: '1.07' }], peel, signal)
  void play(paper, lean([[0], [30, 0.55], [ball ? 16 : 0]]), peel, signal)
  void play(shadow, [{ opacity: 1, translate: `0px ${0.22 * r}px` }, { opacity: 0.5, translate: `${0.5 * r}px ${1.2 * r}px` }], peel, signal)
  // Then its stand-in takes over, already drawn (barely there until now) at the same place and size.
  void play(fly, [{ opacity: 0.01 }, { opacity: 1 }], { duration: 1, delay: peeled, easing: 'steps(1, end)' }, signal)
  void sleep(peeled, signal).then(() => { if (!signal.aborted) note.style.opacity = '0' })
  // Tossed in an arc and down into the basket.
  const path = arc(held, bin, box.height, h), at = (p, s) => ({ translate: `${p.x}px ${p.y}px`, scale: String(s) })
  const big = ball ? 1 : 1.07, small = ball ? 0.62 : 0.3
  void play(fly, [
    { ...at(held, big), offset: 0 },
    ...path.map((p) => ({ ...at(p, big * (ball ? p.s : 1 - 0.45 * p.t)), offset: (toss + (drop - toss) * p.t) / D })),
    { ...at(bin, small), offset: Math.min(0.99, (drop + (D - drop) * 0.78) / D) }, { ...at(bin, small), offset: 1 },
  ], linear, signal)
  void play(spin, ball
    ? [{ rotate: rot, offset: 0 }, { rotate: rot, offset: toss / D }, { rotate: '470deg', offset: drop / D }, { rotate: '560deg', offset: 1 }]
    : [{ rotate: rot, offset: 0 }, { rotate: rot, offset: toss / D }, { rotate: '150deg', offset: drop / D }, { rotate: '185deg', offset: 1 }], linear, signal)
  void play(spin, [{ opacity: 1 }, { opacity: 0 }], { duration: (D - drop) * 0.22, delay: drop + (D - drop) * 0.78, easing: 'linear' }, signal)
  void play(shade, [{ opacity: ball ? 0.55 : 0, translate: `${0.5 * r}px ${1.1 * r}px` }, { opacity: 0, translate: `${1.6 * r}px ${3 * r}px` }], { duration: (drop - toss) * 0.5, delay: toss, easing: 'linear' }, signal)
  const landing = drop + (D - drop) * 0.7
  moved.add(fx.bin)
  void play(fx.bin, [{ translate: '0px 0px', rotate: '0deg' }, { translate: `${0.08 * r}px ${0.06 * r}px`, rotate: '1.2deg', offset: 0.3 }, { translate: `${-0.05 * r}px ${-0.03 * r}px`, rotate: '-0.6deg', offset: 0.6 }, { translate: '0px 0px', rotate: '0deg' }], { duration: Math.min(320, D - landing), delay: landing, fill: 'none' }, signal)
  await sleep(D, signal)
}

/* ---------- Notebook ---------- */

export async function writeLine(para, phase, fx, signal) {
  if (isToday()) return today.writeLine(para, phase, fx, signal)
  const k = k4(phase, true)
  await penOn(para.querySelector('.dk-ink'), fx.pencil, 350 * k, phase.typeMs, 350 * k, signal)
}

/** The eraser goes over each line and its words go behind it; a trace of them stays. */
async function rub(para, phase, fx, tray, signal) {
  const k = k4(phase, true), ink = para.querySelector('.dk-ink')
  if (now.look.texto === 'hoy') {
    const start = startOf(ink)
    if (start) await toolIn(fx.eraser, start.x, start.y, 350 * k, signal)
    await rubOut(ink, fx.eraser, tray, phase.eraseMs, signal)
    void toolOut(fx.eraser, 300 * k, signal)
    await brushOff(tray, 400 * k, signal)
    return { k, lines: [] }
  }
  const lines = linesOf(ink, { ghost: true })
  if (!lines.length) return { k, lines }
  await come(fx.eraser, pathOf(lines)[0].a, 350 * k, signal)
  const tip = await scrub(lines, fx.eraser, phase.eraseMs, (line, t, back) => wipe(line, t, false, back, signal), signal)
  void leave(fx.eraser, tip, 300 * k, signal)
  await sleep(400 * k, signal)
  return { k, lines }
}

export async function rewriteLine(para, phase, fx, tray, toWrite, signal) {
  if (isToday()) return today.rewriteLine(para, phase, fx, tray, toWrite, signal)
  const { k, lines } = await rub(para, phase, fx, tray, signal)
  if (signal.aborted) return
  toWrite()
  const ink = await newInk(para, signal)
  if (signal.aborted || !ink) return
  if (now.look.texto === 'hoy') {
    await penOn(ink, fx.pencil, 250 * k, phase.typeMs, 300 * k, signal)
    return clearTray(tray, 4000)
  }
  clean(lines)
  await writeAfter(ink, fx.pencil, null, 250 * k, phase.typeMs, 300 * k, signal)
}

export async function eraseLine(para, phase, fx, tray, toCollapse, signal) {
  if (isToday()) return today.eraseLine(para, phase, fx, tray, toCollapse, signal)
  const { k } = await rub(para, phase, fx, tray, signal)
  if (signal.aborted) return
  if (now.look.texto === 'hoy') clearTray(tray, 300)
  // The lines below slide up over the gap; the page is laid out again once, when the paragraph really goes.
  const gap = para.offsetHeight + parseFloat(getComputedStyle(para).marginBottom)
  const how = { duration: 420 * k, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }
  void play(para, [{ opacity: 1 }, { opacity: 0 }], { ...how, duration: how.duration * 0.6 }, signal)
  for (let next = para.nextElementSibling; next; next = next.nextElementSibling) {
    moved.add(next)
    void play(next, [{ translate: '0px 0px' }, { translate: `0px ${-gap}px` }], how, signal)
  }
}

/* ---------- Ending ---------- */

export function cleanUp(el, fx, tray) {
  today.cleanUp(el, fx, tray)
  for (const extra of extras) extra.remove()
  extras.clear()
  for (const other of moved) for (const a of other.getAnimations()) a.cancel()
  moved.clear()
  if (!el) return
  el.style.opacity = ''
  for (const part of el.querySelectorAll('.dk-ink, .dk-note__shadow')) { part.style.visibility = ''; part.style.opacity = '' }
}

export function cues(phase, book) {
  const list = today.cues(phase, book)
  if (book || phase.kind !== 'remove' || now.look.tirar !== 'plano') return list
  return [{ at: 0, cue: 'paper' }, { at: phase.ms * 0.3, cue: 'toss' }]
}
