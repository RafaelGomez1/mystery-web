const SEEN_KEY = 'mystery.briefing.seen'

/** Whether this browser has seen the briefing. Kept per browser, not per account: it is about the device in hand. */
export const briefingStore = {
  seen: (): boolean => {
    try {
      return localStorage.getItem(SEEN_KEY) === '1'
    } catch {
      return true
    }
  },
  markSeen() {
    try {
      localStorage.setItem(SEEN_KEY, '1')
    } catch {
      // Storage unavailable (private mode, quota): the briefing just shows again next time.
    }
  },
}
