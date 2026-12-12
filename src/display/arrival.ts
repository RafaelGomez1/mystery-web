/**
 * One-shot flag between the join step and the wall: the teletype arrival plays only on the way in from a code, never on
 * a refresh or a reopened tab. It lives in memory only, so a reload forgets it.
 */
let pending = false

export const arrival = {
  /** The code was just accepted: the wall that opens next plays the arrival. */
  mark() {
    pending = true
  },
  /** Whether the wall should play it. Reading does not consume it (StrictMode reads twice). */
  peek() {
    return pending
  },
  /** The wall has taken it. */
  clear() {
    pending = false
  },
}
