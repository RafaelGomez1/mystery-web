import { useEffectEvent, useLayoutEffect } from 'react'
import { sleep } from './motion'
import { sound, type Cue } from './sound'

/** Plays a cue after `ms`, unless the run was cancelled by then (an unmount, or StrictMode's first pass). */
export const cue = (name: Cue, signal: AbortSignal, ms = 0, seconds?: number) =>
  void sleep(ms, signal).then(() => {
    if (signal.aborted) return
    if (seconds === undefined) sound.play(name)
    else sound.play(name, seconds)
  })

export const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Runs one choreography from the first layout (no flash of its end state), cancelled on unmount. */
export function useChoreography(run: (signal: AbortSignal, reduced: boolean) => Promise<void>, onDone: () => void) {
  const start = useEffectEvent((signal: AbortSignal) => run(signal, reducedMotion()))
  const finish = useEffectEvent(onDone)
  useLayoutEffect(() => {
    const job = new AbortController()
    void start(job.signal).then(() => {
      if (!job.signal.aborted) finish()
    })
    return () => job.abort()
  }, [])
}
