import type { SpanName } from './perf'

/**
 * Counts what the `?perf` readout shows. Pure bookkeeping over times it is given, so it is tested without a browser:
 * PerfProbe owns the clock, the frames and the keys.
 */

/** One frame of a 60 Hz screen: a longer gap between two frames is frames lost. */
const FRAME_MS = 1000 / 60
/** Keys and runs a median is worked out from. */
const KEPT = 200
const median = (list: readonly number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

export type KeyKind = 'portrait' | 'other'
export type KeyFigures = { count: number; median: number; worst: number }
/** `freeze` and `lost` are the worst run's, since one bad unlock is the one the room sees; `median` is the usual freeze. */
export type SpanFigures = { count: number; median: number; freeze: number; lost: number }
export type Figures = { keys: Partial<Record<KeyKind, KeyFigures>>; spans: Partial<Record<SpanName, SpanFigures>> }

type Run = { name: SpanName; last: number; frames: number; lost: number; freeze: number }
type KeySample = { at: number; ms: number }

export class PerfRecorder {
  private readonly runs = new Set<Run>()
  private readonly keys: Record<KeyKind, { count: number; worst: number; samples: KeySample[] }> = {
    portrait: { count: 0, worst: 0, samples: [] },
    other: { count: 0, worst: 0, samples: [] },
  }
  private readonly spans: Figures['spans'] = {}
  private readonly freezes = new Map<SpanName, number[]>()

  get busy() {
    return this.runs.size > 0
  }

  /** Starts a span at `now`; the function returned ends it, at the time it is given. */
  begin(name: SpanName, now: number): (now: number) => void {
    const run: Run = { name, last: now, frames: 0, lost: 0, freeze: 0 }
    this.runs.add(run)
    return (end) => {
      if (!this.runs.delete(run)) return
      this.advance(run, end)
      const before = this.spans[name]
      const lost = run.frames + run.lost > 0 ? run.lost / (run.frames + run.lost) : 0
      const freezes = [...(this.freezes.get(name) ?? []), run.freeze].slice(-KEPT)
      this.freezes.set(name, freezes)
      this.spans[name] = { count: (before?.count ?? 0) + 1, median: median(freezes), freeze: Math.max(before?.freeze ?? 0, run.freeze), lost: Math.max(before?.lost ?? 0, lost) }
    }
  }

  /** A frame was drawn. */
  frame(now: number) {
    for (const run of this.runs) {
      if (now <= run.last) continue
      run.frames += 1
      this.advance(run, now)
    }
  }

  private advance(run: Run, now: number) {
    const gap = now - run.last
    if (gap <= 0) return
    run.last = now
    run.freeze = Math.max(run.freeze, gap)
    run.lost += Math.max(0, Math.round(gap / FRAME_MS) - 1)
  }

  key(kind: KeyKind, at: number, ms: number) {
    const keys = this.keys[kind]
    keys.count += 1
    keys.worst = Math.max(keys.worst, ms)
    keys.samples.push({ at, ms })
    if (keys.samples.length > KEPT) keys.samples.shift()
  }

  /** The browser's own figure for a key already counted. It includes the painting, so the longer of the two holds. */
  correctKey(at: number, ms: number): boolean {
    for (const keys of Object.values(this.keys)) {
      const sample = keys.samples.find((s) => Math.abs(s.at - at) < 1)
      if (!sample) continue
      sample.ms = Math.max(sample.ms, ms)
      keys.worst = Math.max(keys.worst, sample.ms)
      return true
    }
    return false
  }

  /** Forgets whatever is running. */
  drop() {
    this.runs.clear()
  }

  figures(): Figures {
    const keys: Figures['keys'] = {}
    for (const kind of ['portrait', 'other'] as const) {
      const { count, worst, samples } = this.keys[kind]
      if (count > 0) keys[kind] = { count, worst, median: median(samples.map((s) => s.ms)) }
    }
    return { keys, spans: { ...this.spans } }
  }
}
