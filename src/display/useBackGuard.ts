import { useEffect } from 'react'
import { standardKey } from './remoteKeys'

/** A Back the page already saw as a key does not count again when the browser also goes back for it. */
const SAME_PRESS_MS = 500

const armed = () => Boolean((window.history.state as { guard?: boolean } | null)?.guard)
const arm = () => {
  if (!armed()) window.history.pushState({ ...(window.history.state as object | null), guard: true }, '')
}

/**
 * A TV's browser takes Back for itself and leaves the page, and coming back means typing the code again. So the
 * wall keeps one spare history entry: Back spends that one, which is put back, and the page gets the Back instead.
 * Browsers ignore an entry added before the viewer has pressed anything, so it is added on the first press.
 * Leaving the wall is what the TV's Home or Exit button is for.
 */
export function useBackGuard() {
  useEffect(() => {
    const path = window.location.pathname
    let keyAt = -Infinity
    const onPress = () => arm()
    const onKey = (event: KeyboardEvent) => {
      arm()
      if (standardKey(event) === 'Escape') keyAt = performance.now()
    }
    const onPop = () => {
      if (window.location.pathname !== path) return
      arm()
      if (performance.now() - keyAt < SAME_PRESS_MS) return
      const back = new KeyboardEvent('keydown', { key: 'GoBack', bubbles: true, cancelable: true })
      ;(document.activeElement ?? document.body).dispatchEvent(back)
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerup', onPress, true)
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerup', onPress, true)
      window.removeEventListener('popstate', onPop)
    }
  }, [])
}
