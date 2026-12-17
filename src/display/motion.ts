import { useEffectEvent, useLayoutEffect } from 'react'
import { beginSpan, type SpanName } from './perf'

/**
 * The desk's hand-made motion, without hands: a tool's tip riding the handwriting, an eraser rubbing a paragraph
 * out, crumbs brushed off. Plain DOM and timers, so a job can be cancelled with an AbortSignal and everything still
 * runs (on timers alone) where the Web Animations API is missing, as in tests.
 */

export const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const HIDDEN_CLIP = 'inset(-40% 105% -40% -15%)'
const SHOWN_CLIP = 'inset(-40% -15% -40% -15%)'

export const canAnimate = (el: Element | null | undefined): el is Element => !!el && typeof el.animate === 'function'

export const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Runs one choreography from the first layout (no flash of its end state), cancelled on unmount. `name`: how `?perf` lists it. */
export function useChoreography(run: (signal: AbortSignal, reduced: boolean) => Promise<void>, onDone: () => void, name?: SpanName) {
  const start = useEffectEvent((signal: AbortSignal) => run(signal, reducedMotion()))
  const finish = useEffectEvent(onDone)
  const measure = useEffectEvent(() => (name ? beginSpan(name) : undefined))
  useLayoutEffect(() => {
    const job = new AbortController()
    const end = measure()
    void start(job.signal).then(() => {
      end?.()
      if (!job.signal.aborted) finish()
    })
    return () => {
      job.abort()
      end?.()
    }
  }, [])
}

/** Waits, or stops waiting as soon as the job is cancelled. */
export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve()
    const timer = setTimeout(done, Math.max(0, ms))
    signal.addEventListener('abort', done, { once: true })
    function done() {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
  })
}

/** A frame longer than this means the TV is still busy with something else. */
const BUSY_FRAME_MS = 34
const CALM_FRAMES = 4

/** Waits for a few frames in a row to come on time, so that a moment does not start over leftover work. `maxMs` at most. */
export function calm(signal: AbortSignal, maxMs: number): Promise<void> {
  if (typeof requestAnimationFrame !== 'function') return Promise.resolve()
  const found = new AbortController()
  let last = performance.now()
  let inTime = 0
  const tick = () => {
    if (signal.aborted || found.signal.aborted) return
    const now = performance.now()
    inTime = now - last <= BUSY_FRAME_MS ? inTime + 1 : 0
    last = now
    if (inTime >= CALM_FRAMES) found.abort()
    else requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  return Promise.race([sleep(maxMs, found.signal), sleep(maxMs, signal)]).then(() => found.abort())
}

/** Plays keyframes and resolves when they end (on the clock alone where animations are not supported). */
export function play(el: Element | null | undefined, keyframes: Keyframe[], options: KeyframeAnimationOptions & { duration: number }, signal: AbortSignal) {
  if (canAnimate(el) && !signal.aborted) el.animate(keyframes, { easing: EASE, fill: 'both', ...options })
  return sleep(options.duration + Number(options.delay ?? 0), signal)
}

/**
 * Resolves once what is playing on these elements has really finished on screen: a busy TV draws it later than the
 * clock says. `maxMs` at most, and at once where animations are not supported.
 */
export async function landed(els: readonly (Element | null)[], maxMs: number, signal: AbortSignal): Promise<void> {
  const playing = els.flatMap((el) => el?.getAnimations?.() ?? [])
  await Promise.race([Promise.allSettled(playing.map((a) => a.finished)), sleep(maxMs, signal)])
}

/** Calls `frame` with the progress (0 → 1) on every animation frame for `ms`, then once more at 1. */
export function frames(ms: number, signal: AbortSignal, frame: (t: number, elapsed: number) => void): Promise<void> {
  const start = Date.now()
  let raf = 0
  const tick = () => {
    if (signal.aborted) return
    const elapsed = Date.now() - start
    frame(Math.min(1, elapsed / ms), elapsed)
    if (elapsed < ms && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(tick)
  }
  tick()
  return sleep(ms, signal).then(() => {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
    if (!signal.aborted) frame(1, ms)
  })
}

/** Cancels every animation on an element and inside it (each job leaves the DOM as React drew it). */
export function settle(el: Element | null | undefined) {
  if (!el || typeof el.getAnimations !== 'function') return
  for (const a of el.getAnimations({ subtree: true })) a.cancel()
}

/* ---------- tools ---------- */

const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/** Puts a tool's tip on a screen point. `lift` (0 → 1) raises it off the paper: its shadow grows. */
export function place(tool: HTMLElement | null, x: number, y: number, lift = 0) {
  if (!tool) return
  const origin = tool.parentElement?.getBoundingClientRect()
  const ox = origin?.left ?? 0
  const oy = origin?.top ?? 0
  tool.style.translate = `${x - ox}px ${y - oy - lift * rem() * 0.35}px`
  tool.style.setProperty('--lift', String(lift))
  tool.dataset.x = String(x)
  tool.dataset.y = String(y)
}

/** The tool comes in from the right, from above the desk, and lands on the point. */
export async function toolIn(tool: HTMLElement | null, x: number, y: number, ms: number, signal: AbortSignal) {
  if (!tool) return sleep(ms, signal)
  const r = rem()
  place(tool, x + 12 * r, y + 5 * r, 1)
  tool.style.opacity = '0'
  tool.dataset.active = ''
  await frames(ms, signal, (t) => {
    const e = 1 - Math.pow(1 - t, 3)
    place(tool, x + 12 * r * (1 - e), y + 5 * r * (1 - e), 1 - e)
    tool.style.opacity = String(Math.min(1, t * 2))
  })
}

/** The tool lifts away up and to the right. */
export async function toolOut(tool: HTMLElement | null, ms: number, signal: AbortSignal) {
  if (!tool) return sleep(ms, signal)
  const r = rem()
  const x = Number(tool.dataset.x ?? 0)
  const y = Number(tool.dataset.y ?? 0)
  await frames(ms, signal, (t) => {
    const e = t * t
    place(tool, x + 11 * r * e, y - 4 * r * e, e)
    tool.style.opacity = String(1 - t)
  })
  hideTool(tool)
}

export function hideTool(tool: HTMLElement | null) {
  if (!tool) return
  tool.style.opacity = '0'
  delete tool.dataset.active
}

/* ---------- writing ---------- */

const jitter = (i: number) => {
  const x = Math.sin(i * 12.9898 + 3.1) * 43758.5453
  return x - Math.floor(x)
}

/** Where on the screen a letter's ink is, part way through it. */
function tipOn(ch: Element, p: number, i: number) {
  const r = ch.getBoundingClientRect()
  return { x: r.left + r.width * p, y: r.top + r.height * (0.6 + 0.1 * Math.sin(p * 6.3 + i)) }
}

/** The first letter's place: where a tool goes to start writing. */
export function startOf(container: Element | null) {
  const ch = container?.querySelector('.dk-ch')
  return ch ? tipOn(ch, 0, 0) : null
}

/**
 * Handwriting: each letter (`.dk-ch`) is uncovered left to right in `ms`, while the tool's tip rides along it and
 * lifts between words. The letters stay uncovered afterwards (the animations hold their end state).
 */
export async function handwrite(container: Element | null, tool: HTMLElement | null, ms: number, signal: AbortSignal) {
  const chars = [...(container?.querySelectorAll<HTMLElement>('.dk-ch') ?? [])]
  if (chars.length === 0) return sleep(ms, signal)
  // Uneven letters and a pause between words, scaled to fit the time given.
  const at: number[] = []
  let t = 0
  chars.forEach((c, i) => {
    at.push(t)
    t += 0.75 + 0.5 * jitter(i)
    if (c === c.parentElement?.lastElementChild) t += 0.9
  })
  const unit = ms / (t + 1.5)
  const len = unit * 1.5
  for (let i = 0; i < chars.length; i++) at[i] *= unit
  chars.forEach((c, i) => {
    if (canAnimate(c)) c.animate([{ clipPath: HIDDEN_CLIP }, { clipPath: SHOWN_CLIP }], { duration: len, delay: at[i], easing: 'linear', fill: 'both' })
  })
  await frames(ms, signal, (_, e) => {
    if (!tool) return
    let i = 0
    while (i + 1 < chars.length && at[i + 1] <= e) i++
    const p = Math.min(1, (e - at[i]) / len)
    let { x, y } = tipOn(chars[i], p, i)
    let lift = 0
    const next = at[i + 1]
    if (p >= 1 && next !== undefined) {
      const n = tipOn(chars[i + 1], 0, i + 1)
      const q = Math.min(1, (e - at[i] - len) / Math.max(1, next - at[i] - len * 0.6))
      const s = q * q * (3 - 2 * q)
      x += (n.x - x) * s
      y += (n.y - y) * s
      lift = Math.sin(q * Math.PI) * 0.6
    }
    place(tool, x, y, lift)
  })
}

/* ---------- rubbing out ---------- */

type Letter = { el: HTMLElement; x: number; y: number; w: number; h: number; rub: number }

/**
 * The eraser scrubs every line of `container`, snaking from one to the next: each pass fades the letters it covers
 * a little more, and leaves rubber crumbs in `crumbs`. With `fade: false` only the tool moves (the marker
 * scribbling over a post-it).
 */
export async function rubOut(
  container: HTMLElement | null,
  tool: HTMLElement | null,
  crumbs: HTMLElement | null,
  ms: number,
  signal: AbortSignal,
  fade = true,
) {
  const letters: Letter[] = [...(container?.querySelectorAll<HTMLElement>('.dk-ch') ?? [])].map((el) => ({
    el,
    x: el.offsetLeft,
    y: el.offsetTop,
    w: el.offsetWidth,
    h: el.offsetHeight,
    rub: 0,
  }))
  if (!container || letters.length === 0) return sleep(ms, signal)
  const r = rem()
  const rows = [...new Set(letters.map((l) => l.y))].sort((a, b) => a - b)
  const lines = rows.map((y, k) => {
    const on = letters.filter((l) => l.y === y)
    const x0 = Math.min(...on.map((l) => l.x)) - 0.3 * r
    const x1 = Math.max(...on.map((l) => l.x + l.w)) + 0.3 * r
    return { on, y: y + (on[0]?.h ?? 0) * 0.55, from: k % 2 ? x1 : x0, to: k % 2 ? x0 : x1 }
  })
  const lengths = lines.map((l) => Math.abs(l.to - l.from) || 1)
  const total = lengths.reduce((a, b) => a + b, 0)
  const box = container.getBoundingClientRect()
  const tray = crumbs?.getBoundingClientRect()
  const width = 1.25 * r
  let last = 0
  let spawn = 0
  await frames(ms, signal, (t, elapsed) => {
    const dt = elapsed - last
    last = elapsed
    // Distance along the snake, then the line it is on.
    let d = t * total
    let k = 0
    while (k < lines.length - 1 && d > lengths[k]) d -= lengths[k++]
    const line = lines[k]
    const q = Math.min(1, d / lengths[k])
    const osc = Math.sin((elapsed / 1000) * 7 * Math.PI * 2)
    const ex = line.from + (line.to - line.from) * q + r * osc
    const ey = line.y + 0.12 * r * Math.sin((elapsed / 1000) * 7 * Math.PI + k)
    tool?.style.setProperty('--tilt', `${-14 + 3 * osc}deg`)
    place(tool, box.left + ex, box.top + ey)
    if (fade) {
      for (const l of line.on) {
        if (Math.abs(ex - (l.x + l.w / 2)) < width / 2 + l.w / 2) {
          l.rub += dt / 120
          l.el.style.opacity = String(1 - 0.94 * Math.min(1, l.rub))
        }
      }
    }
    spawn += dt
    if (fade && crumbs && tray && spawn > 34 && crumbs.childElementCount < 46) {
      spawn = 0
      const crumb = document.createElement('i')
      crumb.className = 'dk-crumb'
      const n = crumbs.childElementCount
      crumb.style.left = `${box.left - tray.left + ex + (jitter(n) - 0.5) * 0.8 * r}px`
      crumb.style.top = `${box.top - tray.top + ey + (jitter(n + 7) - 0.2) * 0.6 * r}px`
      crumb.style.setProperty('--s', `${(0.12 + jitter(n + 3) * 0.2) * r}px`)
      crumb.style.rotate = `${jitter(n + 5) * 180}deg`
      if (jitter(n + 11) > 0.6) crumb.dataset.dirty = ''
      crumbs.append(crumb)
    }
  })
  if (!fade) return
  // Whatever was only grazed goes too; the faintest ghost of each letter stays on the paper.
  for (const l of letters) l.el.style.opacity = String(Math.min(Number(l.el.style.opacity || 1), 0.06 + 0.06 * jitter(l.x + l.y)))
  if (crumbs && tray) {
    for (const line of lines) {
      const smear = document.createElement('i')
      smear.className = 'dk-smear'
      smear.style.left = `${box.left - tray.left + Math.min(line.from, line.to)}px`
      smear.style.top = `${box.top - tray.top + line.y - 0.6 * r}px`
      smear.style.width = `${Math.abs(line.to - line.from)}px`
      smear.style.height = `${1.1 * r}px`
      crumbs.append(smear)
    }
  }
}

/** The crumbs are swept off the page, left to right. */
export async function brushOff(crumbs: HTMLElement | null, ms: number, signal: AbortSignal) {
  const bits = [...(crumbs?.querySelectorAll<HTMLElement>('.dk-crumb') ?? [])]
  if (bits.length === 0) return sleep(ms, signal)
  const r = rem()
  const lefts = bits.map((b) => parseFloat(b.style.left) || 0)
  const min = Math.min(...lefts)
  const span = Math.max(1, Math.max(...lefts) - min)
  await Promise.all(
    bits.map((b, i) =>
      play(
        b,
        [{ translate: '0 0', opacity: 1 }, { translate: `${(3 + jitter(i) * 4) * r}px ${(0.6 + jitter(i + 1) * 1.6) * r}px`, opacity: 0 }],
        { duration: ms * 0.6, delay: ((lefts[i] - min) / span) * ms * 0.4, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
        signal,
      ),
    ),
  )
  for (const b of bits) b.remove()
}

/** Clears the crumb tray: smears fade out over `fadeMs` (even after the job is over), anything else goes now. */
export function clearTray(crumbs: HTMLElement | null, fadeMs: number) {
  if (!crumbs) return
  const own = new AbortController().signal
  for (const el of [...crumbs.children]) {
    if (fadeMs > 0 && el.classList.contains('dk-smear')) void play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: fadeMs, easing: 'linear' }, own).then(() => el.remove())
    else el.remove()
  }
}
