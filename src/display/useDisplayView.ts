import { useCallback, useEffect, useRef, useState } from 'react'
import { IDLE_RETURN_MS, INPUT_GRACE_MS, TAKEOVER_MS, reactionFor, type Reaction, type TakeoverKind, type ViewId } from './displayModel'

/**
 * The wall's view state: which view is showing, a takeover (hint, solution, accusation) and the idle
 * return to the board. Local input (remote, keyboard, touch) is the only way to switch by hand.
 * A takeover waits while someone has used the controller in the last 10 s, and then still shows.
 */
export function useDisplayView(home: ViewId = 'board') {
  const [view, setView] = useState<ViewId>(home)
  const [takeover, setTakeover] = useState<TakeoverKind | null>(null)
  const lastInput = useRef(-Infinity)
  const holdOpen = useRef(false)
  const token = useRef(0)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const returnTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const queued = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const viewRef = useRef<ViewId>(home)
  const homeRef = useRef<ViewId>(home)

  const show = useCallback((next: ViewId) => {
    viewRef.current = next
    setView(next)
  }, [])

  const armIdle = useCallback(() => {
    clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(function back() {
      if (viewRef.current === homeRef.current) return
      // Reading an evidence pauses the return: check again later.
      if (holdOpen.current) {
        idleTimer.current = setTimeout(back, IDLE_RETURN_MS)
        return
      }
      show(homeRef.current)
    }, IDLE_RETURN_MS)
  }, [show])

  /** Any intentional controller input: remembers it (takeovers wait) and restarts the idle clock. */
  const touch = useCallback(() => {
    lastInput.current = Date.now()
    armIdle()
  }, [armIdle])

  const select = useCallback(
    (next: ViewId) => {
      token.current += 1
      clearTimeout(returnTimer.current)
      setTakeover(null)
      show(next)
      touch()
    },
    [show, touch],
  )

  const apply = useCallback(
    (reaction: Reaction) => {
      if (reaction.takeover) {
        setTakeover(reaction.takeover)
        return
      }
      const before = viewRef.current
      const mine = ++token.current
      // The accusation outranks anything still waiting for the controller to rest.
      if (reaction.stay) {
        setTakeover(null)
        queued.current.forEach(clearTimeout)
        queued.current.clear()
      }
      show(reaction.view)
      clearTimeout(returnTimer.current)
      // The accusation view stays until someone moves away by hand (or the idle return brings it back).
      if (reaction.stay) return
      returnTimer.current = setTimeout(() => {
        if (token.current === mine) show(before)
      }, TAKEOVER_MS)
    },
    [show],
  )

  const react = useCallback(
    (event: { type: string; replayed: boolean }) => {
      const reaction = reactionFor(event, Date.now(), -Infinity)
      if (!reaction) return
      // The accusation never waits for the controller to rest.
      if (reaction.stay) {
        apply(reaction)
        return
      }
      const wait = lastInput.current + INPUT_GRACE_MS - Date.now()
      if (wait <= 0) {
        apply(reaction)
        return
      }
      const timer = setTimeout(() => {
        queued.current.delete(timer)
        apply(reaction)
      }, wait)
      queued.current.add(timer)
    },
    [apply],
  )

  // The wall moves to its new resting view when the accusation opens, unless someone is reading elsewhere.
  useEffect(() => {
    const before = homeRef.current
    homeRef.current = home
    if (before !== home && viewRef.current === before) show(home)
  }, [home, show])

  const setEvidenceOpen = useCallback((open: boolean) => {
    holdOpen.current = open
  }, [])

  const dismissTakeover = useCallback(() => setTakeover(null), [])

  useEffect(() => {
    const timers = queued.current
    return () => {
      clearTimeout(idleTimer.current)
      clearTimeout(returnTimer.current)
      timers.forEach(clearTimeout)
    }
  }, [])

  return { view, takeover, select, touch, react, setEvidenceOpen, dismissTakeover }
}
