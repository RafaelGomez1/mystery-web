import { useEffect, useRef, useState } from 'react'
import { diffNotes, finishJob, jobTiming, startJob, type Job, type NoteMap, type Staged, type Timing } from './noteStage'

/** A live board event arms the stage for this long: a read that changes notes inside the window plays. */
export const ARM_MS = 12_000

type Options = {
  /** Both the board and the characters are read: until then nothing is a change. */
  ready: boolean
  /** The notes as the server has them now (stable identity until the data changes). */
  source: NoteMap
  /** Bumped for every live (non-replayed) board event. */
  liveSignal: number
  reduced: boolean
  /** Called when a job starts, with its timing: the sounds hang off this. */
  onJob?: (job: Job, timing: Timing) => void
}

/**
 * Turns "the board now" into what the desk shows: the first read, a reconnect and a replay are placed at once;
 * a change that follows a live event is queued and played one note at a time. The server stays the source of
 * truth: when the queue is empty the stage equals the source.
 */
export function useNoteStage({ ready, source, liveSignal, reduced, onJob }: Options): Staged {
  const [staged, setStaged] = useState<Staged>({ notes: source, phases: {} })
  const target = useRef<NoteMap | null>(null)
  const queue = useRef<Job[]>([])
  const current = useRef<Job | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const armedUntil = useRef(0)
  const signal = useRef(liveSignal)
  const options = useRef({ reduced, onJob })
  useEffect(() => {
    options.current = { reduced, onJob }
  })

  // The queue advances itself when a job ends, so the step lives in a ref.
  const pump = useRef<() => void>(() => {})
  useEffect(() => {
    pump.current = () => {
      if (current.current || queue.current.length === 0) return
      const job = queue.current.shift() as Job
      current.current = job
      const timing = jobTiming(job, queue.current.length, options.current.reduced)
      setStaged((s) => startJob(s, job, timing))
      options.current.onJob?.(job, timing)
      timer.current = setTimeout(() => {
        setStaged((s) => finishJob(s, job))
        current.current = null
        pump.current()
      }, timing.ms)
    }
  })

  useEffect(() => {
    if (liveSignal === signal.current) return
    signal.current = liveSignal
    armedUntil.current = Date.now() + ARM_MS
  }, [liveSignal])

  useEffect(() => {
    if (!ready) return
    const before = target.current
    target.current = source
    const settle = () => {
      clearTimeout(timer.current)
      queue.current = []
      current.current = null
      setStaged({ notes: source, phases: {} })
    }
    // The first complete read is only a baseline: loading must never look like a flood of new notes.
    if (!before) return settle()
    const jobs = diffNotes(before, source)
    if (jobs.length === 0) return
    if (Date.now() > armedUntil.current) return settle()
    queue.current.push(...jobs)
    pump.current()
  }, [ready, source])

  useEffect(() => () => clearTimeout(timer.current), [])
  return staged
}
