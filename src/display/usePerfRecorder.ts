import { useEffect, useState } from 'react'
import { listen } from './perf'
import { PerfRecorder, type Figures } from './perfRecorder'

/** How long a change of portrait is watched: its turn (420 ms) and a little after. */
const PORTRAIT_MS = 500
/** Redrawing the readout costs a frame: it waits until nothing has moved for this long. */
const REST_MS = 200

const EMPTY: Figures = { keys: {}, spans: {} }
const onPortrait = () => document.activeElement?.matches('.dk-polaroid') ?? false

/**
 * Measures the page while it is mounted: frames only while a named animation runs, and each key from when it was
 * pressed until the frame that answers it. The figures only change once everything is still.
 */
export function usePerfRecorder(): Figures {
  const [figures, setFigures] = useState(EMPTY)

  useEffect(() => {
    const recorder = new PerfRecorder()
    let frame = 0
    let rest: ReturnType<typeof setTimeout> | undefined
    let portrait: ReturnType<typeof setTimeout> | undefined
    let endPortrait: (() => void) | null = null
    // A key waiting for its frame. The copy `translate` (remote.ts) sends for a TV's own key names comes while the
    // original waits, and is not a second key.
    let waiting = false
    let hidden = false

    const refresh = () => {
      clearTimeout(rest)
      rest = setTimeout(() => {
        if (!recorder.busy && !waiting) setFigures(recorder.figures())
      }, REST_MS)
    }
    const tick = (now: number) => {
      recorder.frame(now)
      frame = recorder.busy ? requestAnimationFrame(tick) : 0
    }
    const begin = (name: Parameters<PerfRecorder['begin']>[0], from = performance.now()) => {
      const end = recorder.begin(name, from)
      if (!frame) frame = requestAnimationFrame(tick)
      return () => {
        end(performance.now())
        refresh()
      }
    }

    // Runs right after the frame it is asked from has been painted.
    const painted = new MessageChannel()
    let onPainted = () => {}
    painted.port1.onmessage = () => onPainted()

    const onKey = (event: KeyboardEvent) => {
      if (waiting) return
      waiting = true
      hidden = false
      const now = performance.now()
      // Some TV browsers stamp events with another clock.
      const at = event.timeStamp > 0 && event.timeStamp <= now && now - event.timeStamp < 10_000 ? event.timeStamp : now
      const from = document.activeElement
      // Closing a character's card hands focus back to its portrait: no one moved along the board.
      const closing = from?.closest('.dk-focus') != null
      requestAnimationFrame(() => {
        const moved = !closing && document.activeElement !== from && onPortrait()
        if (moved) {
          clearTimeout(portrait)
          endPortrait?.()
          endPortrait = begin('portrait', at)
          portrait = setTimeout(() => endPortrait?.(), PORTRAIT_MS)
        }
        onPainted = () => {
          waiting = false
          if (!hidden) recorder.key(moved ? 'portrait' : 'other', at, performance.now() - at)
          refresh()
        }
        painted.port2.postMessage(null)
      })
    }
    // No frames come while the page is hidden, and that is not a freeze.
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return
      hidden = true
      recorder.drop()
    }

    // Where the browser has it (Chrome 76 and later), its own figure also counts the painting.
    let observer: PerformanceObserver | undefined
    if (typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes?.includes('event')) {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (entry.name === 'keydown' && recorder.correctKey(entry.startTime, entry.duration)) refresh()
      })
      observer.observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit)
    }

    listen(begin)
    // Capture, and before the app's own listeners: a key counts even when the page drops it.
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      listen(null)
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('visibilitychange', onVisibility)
      observer?.disconnect()
      painted.port1.close()
      cancelAnimationFrame(frame)
      clearTimeout(rest)
      clearTimeout(portrait)
    }
  }, [])

  return figures
}
