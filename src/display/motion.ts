import { useEffectEvent, useLayoutEffect } from 'react'
import { beginSpan, type SpanName } from './perf'

/**
 * What the Display's choreographies are made of: play, wait, know when something has landed. Plain DOM and timers, so a
 * job can be cancelled with an AbortSignal and everything still runs (on timers alone) where the Web Animations API is
 * missing, as in tests.
 */

export const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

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
