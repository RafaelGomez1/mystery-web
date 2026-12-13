import { sleep } from './motion'
import { sound, type Cue } from './sound'

export { reducedMotion, useChoreography } from './motion'

/** Plays a cue after `ms`, unless the run was cancelled by then (an unmount, or StrictMode's first pass). */
export const cue = (name: Cue, signal: AbortSignal, ms = 0, seconds?: number) =>
  void sleep(ms, signal).then(() => {
    if (signal.aborted) return
    if (seconds === undefined) sound.play(name)
    else sound.play(name, seconds)
  })
