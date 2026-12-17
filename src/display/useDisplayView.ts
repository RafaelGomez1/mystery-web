import { useCallback, useEffect, useRef, useState } from 'react'
import { IDLE_RETURN_MS, INPUT_GRACE_MS, PEEK_MS, reactionFor, type MomentKind, type Reaction, type ViewId } from './displayModel'

/**
 * The wall's view state: which view is showing, a tape moment (stage unlocked, solution revealed,
 * accusation begins) and the idle return to the board. `view` is where the wall is going, `shown` what it shows.
 * Local input (remote, keyboard, touch) is the only way to switch by hand.
 * A reaction waits while someone has used the controller in the last 4 s, and then still shows.
 */
export function useDisplayView(home: ViewId = 'board') {
  const [view, setView] = useState<ViewId>(home)
  // The view a moment found on the wall, kept on screen until its tape covers it: the next one is put up behind.
  const [held, setHeld] = useState<ViewId | null>(null)
  // `id` tells two moments of the same kind apart, so a second unlock replays instead of being ignored.
  const [moment, setMoment] = useState<{ kind: MomentKind; id: number } | null>(null)
  const momentId = useRef(0)
  const momentUp = useRef(false)
  // Moments play one at a time, in arrival order: a solution reveal followed at once by a stage unlock is two
  // moments, not one cutting the other short. The accusation is the exception and clears the line.
  const momentLine = useRef<MomentKind[]>([])
  // How many moments are still to come (waiting in line, or held back by the controller grace): the phone stays quiet for them.
  const [backlog, setBacklog] = useState(0)
  const calmWaiters = useRef<(() => void)[]>([])
  const lastInput = useRef(-Infinity)
  const holdOpen = useRef(false)
  const token = useRef(0)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const returnTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Reactions held back by the controller grace; the flag says whether the reaction carries a moment.
  const queued = useRef<Map<ReturnType<typeof setTimeout>, boolean>>(new Map())
  const viewRef = useRef<ViewId>(home)
  const homeRef = useRef<ViewId>(home)

  const isCalm = () => !momentUp.current && momentLine.current.length === 0 && ![...queued.current.values()].some(Boolean)

  /** Publishes what is still to come, and releases whoever waits for the wall to be calm. */
  const sync = useCallback(() => {
    setBacklog(momentLine.current.length + [...queued.current.values()].filter(Boolean).length)
    if (isCalm()) {
      const waiting = calmWaiters.current
      calmWaiters.current = []
      waiting.forEach((run) => run())
    }
  }, [])

  const startMoment = useCallback((kind: MomentKind) => {
    momentUp.current = true
    setMoment({ kind, id: ++momentId.current })
  }, [])

  const clearMoments = useCallback(() => {
    momentLine.current = []
    momentUp.current = false
    setMoment(null)
    setHeld(null)
  }, [])

  /** The moment covers the wall: the view it brings may go up. */
  const uncover = useCallback(() => setHeld(null), [])

  /** Runs `run` now if no moment is up, in line or about to start; otherwise right after the last one ends. */
  const whenCalm = useCallback((run: () => void) => {
    if (isCalm()) run()
    else calmWaiters.current.push(run)
  }, [])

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
      clearMoments()
      sync()
      show(next)
      touch()
    },
    [show, touch, clearMoments, sync],
  )

  const apply = useCallback(
    (reaction: Reaction) => {
      if (reaction.moment) {
        // Behind a moment still playing, it waits its turn (the accusation does not wait).
        if (momentUp.current && !reaction.stay) momentLine.current.push(reaction.moment)
        else {
          momentLine.current = []
          startMoment(reaction.moment)
        }
        sync()
      }
      if (!reaction.view) return
      const before = viewRef.current
      const mine = ++token.current
      // An open evidence lies over everything, the tape too: then the wall changes at once, which closes it.
      if (reaction.moment && !document.querySelector('dialog[open]')) setHeld((kept) => kept ?? before)
      // The accusation outranks anything still waiting for the controller to rest.
      if (reaction.stay) {
        if (!reaction.moment) clearMoments()
        queued.current.forEach((_, timer) => clearTimeout(timer))
        queued.current.clear()
        sync()
      }
      show(reaction.view)
      clearTimeout(returnTimer.current)
      // The accusation view stays until someone moves away by hand (or the idle return brings it back).
      if (reaction.stay) return
      // The peek is counted from when the wall can be seen again, after its moment.
      whenCalm(() => {
        if (token.current !== mine) return
        returnTimer.current = setTimeout(() => {
          if (token.current === mine) show(before)
        }, PEEK_MS)
      })
    },
    [show, startMoment, clearMoments, sync, whenCalm],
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
        sync()
      }, wait)
      queued.current.set(timer, Boolean(reaction.moment))
      sync()
    },
    [apply, sync],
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

  const endMoment = useCallback(() => {
    const next = momentLine.current.shift()
    if (next) {
      startMoment(next)
      sync()
      return
    }
    momentUp.current = false
    setMoment(null)
    setHeld(null)
    sync()
  }, [startMoment, sync])

  useEffect(() => {
    const timers = queued.current
    return () => {
      clearTimeout(idleTimer.current)
      clearTimeout(returnTimer.current)
      timers.forEach((_, timer) => clearTimeout(timer))
    }
  }, [])

  return { view, shown: held ?? view, uncover, moment, momentPending: backlog > 0, whenCalm, select, touch, react, setEvidenceOpen, endMoment }
}
