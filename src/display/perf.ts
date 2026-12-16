/**
 * Names the Display's animations for the `?perf` readout (PerfProbe). Without it nothing listens, and a span costs one
 * function call: no clock, no frame, no timer.
 */
export type SpanName =
  | 'portrait'
  | 'ticketPrint'
  | 'ticketFly'
  | 'postitAdd'
  | 'postitEdit'
  | 'postitRemove'
  | 'bookAdd'
  | 'bookEdit'
  | 'bookRemove'
  | 'phone'
  | 'unlock'
  | 'solution'
  | 'accusation'
  | 'finale'

type Begin = (name: SpanName) => () => void

const nothing = () => {}
let listener: Begin | null = null

/** The readout, while it is mounted. */
export function listen(begin: Begin | null) {
  listener = begin
}

/** An animation starts; call what it returns when it ends (more than once does no harm). */
export const beginSpan: Begin = (name) => listener?.(name) ?? nothing

/** Runs `job` as a span, however it ends. */
export async function measured<T>(name: SpanName, job: () => Promise<T>): Promise<T> {
  const end = beginSpan(name)
  try {
    return await job()
  } finally {
    end()
  }
}
