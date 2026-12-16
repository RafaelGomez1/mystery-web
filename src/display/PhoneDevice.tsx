import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type PhoneEntry } from '../api/client'
import '../styles/phone.css'
import { PhoneCallScreen, PhoneCalls } from './PhoneCalls'
import { PhoneMessages } from './PhoneMessages'
import { PHONE_KEY, viewForKey, viewsFor, type ViewId } from './displayModel'
import { PhIconChat, PhIconClose, PhoneHome, PhoneLock, PhoneStatusBar, type PhoneCharacter } from './PhoneParts'
import {
  AUTO_OPEN_MS,
  BANNER_MS,
  IDLE_RETURN_MS,
  WALL_IDLE_MS,
  LIVE_CREDIT_MS,
  SHAKE_MS,
  backFrom,
  bannerOf,
  buildThreads,
  hintMessage,
  callsNewestFirst,
  freshEntries,
  idleRing,
  idleScreen,
  wallIdleScreen,
  loadStore,
  markThreadRead,
  missedUnseen,
  saveStore,
  stepRing,
  type Banner,
  type ChiefHint,
  type Outcome,
  type PhoneStore,
  type Ring,
  type RingAction,
  type Screen,
} from './phoneModel'
import { beginSpan } from './perf'
import { RING_EVERY_MS, sound } from './sound'
import { phoneAudioPlaying } from './usePhoneAudio'

/** The phone's way up or down (`--t-slow`) and a little after, as `?perf` watches it. */
const PHONE_MOVE_MS = 700

const PAGE = 100
const RING_TICK_MS = 500

type Props = {
  investigationId: string
  characters: PhoneCharacter[]
  /** `count` goes up on every live (not replayed) phone event; `type` is that event's type. */
  signal: { count: number; type: string | null; numbers?: number[] }
  /** The hints revealed so far, which the phone shows as texts from the Comisario. Undefined until the state is read. */
  hints?: ChiefHint[]
  /** `count` goes up on every live (not replayed) hint reveal. */
  hintSignal?: number
  /** A tape moment covers the desk: the ring is silenced, but a call still pending stays pending. */
  suspended: boolean
  /** Narrow or portrait layout: the phone is a floating button that opens over the board. */
  compact?: boolean
  /** The wall's views: the number key of one puts the phone away. */
  views?: readonly ViewId[]
}

/** How long the phone's own move takes right now (0 when it does not travel: reduced motion, a small screen). */
function settleMs(el: HTMLElement): number {
  const style = getComputedStyle(el)
  const list = (v: string) => v.split(',').map((x) => (parseFloat(x) || 0) * (x.trim().endsWith('ms') ? 1 : 1000))
  const durations = list(style.transitionDuration)
  const delays = list(style.transitionDelay)
  return Math.max(0, ...durations.map((d, i) => d + (delays[i % delays.length] ?? 0)))
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* vibration is a bonus where the device has it */
  }
}

/**
 * The case phone, seen from above on the desk. A generic modern smartphone with two working apps (Calls and
 * Messages). It sleeps on the lock screen; a live message wakes it with a banner and a buzz and, after two
 * seconds, opens the thread; a live call jumps to the incoming-call screen and rings until it is answered or
 * missed. Entries held on load, or replayed by a reconnect, never wake it.
 */
export function PhoneDevice({ investigationId, characters, signal, hints, hintSignal = 0, suspended, compact = false, views = viewsFor(false) }: Props) {
  const { t, i18n } = useTranslation()
  const unknownName = t('display.phone.unknown')
  const chiefName = t('display.phone.chief')

  const phone = useQuery({
    queryKey: ['phone', investigationId],
    queryFn: async () => {
      // The API serves at most 100 entries per page: keep reading after the last number we hold.
      const all: PhoneEntry[] = []
      for (;;) {
        const { entries } = await api.searchPhone(investigationId, all.at(-1)?.number ?? 0)
        all.push(...entries)
        if (entries.length < PAGE) return all
      }
    },
  })
  const data = phone.data
  const entries = useMemo(() => data ?? [], [data])

  /* ---------- state ---------- */
  const [screen, setScreenState] = useState<Screen>({ name: 'lock' })
  const screenRef = useRef(screen)
  const [store, setStoreState] = useState<PhoneStore>(() => loadStore(investigationId))
  const storeRef = useRef(store)
  const [ring, setRingState] = useState<Ring>(idleRing)
  const ringRef = useRef(ring)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [announce, setAnnounce] = useState('')
  const [shaking, setShaking] = useState(false)
  const [open, setOpen] = useState(!compact)
  // On the wall: the phone is going back down. It keeps its screen until it lies docked, like it came up with one.
  const [lowering, setLowering] = useState(false)
  const [activity, setActivity] = useState(0)
  const [clock, setClock] = useState(() => Date.now())
  const [focusTick, setFocusTick] = useState(0)

  const rootRef = useRef<HTMLDivElement>(null)
  const autoOpen = useRef<number | undefined>(undefined)
  const refocus = useRef(false)

  const setScreen = useCallback((next: Screen | ((s: Screen) => Screen)) => {
    const resolved = typeof next === 'function' ? next(screenRef.current) : next
    screenRef.current = resolved
    setScreenState(resolved)
  }, [])
  /** A move the phone makes by itself keeps focus inside the phone if it was there (d-pad users). */
  const autoGo = useCallback(
    (next: Screen | ((s: Screen) => Screen)) => {
      refocus.current = Boolean(rootRef.current?.contains(document.activeElement))
      setScreen(next)
    },
    [setScreen],
  )
  /** A move the person makes: focus lands on the first control of the new screen. */
  const go = useCallback(
    (next: Screen) => {
      refocus.current = true
      setScreen(next)
    },
    [setScreen],
  )

  const updateStore = useCallback(
    (fn: (s: PhoneStore) => PhoneStore) => {
      const next = fn(storeRef.current)
      if (next === storeRef.current) return
      storeRef.current = next
      setStoreState(next)
      saveStore(investigationId, next)
    },
    [investigationId],
  )

  const applyOutcomes = useCallback(
    (outcomes: Outcome[]) => {
      if (outcomes.length === 0) return
      updateStore((s) => ({ ...s, calls: { ...s.calls, ...Object.fromEntries(outcomes.map((o) => [o.number, o.status])) } }))
    },
    [updateStore],
  )
  const dispatchRing = useCallback(
    (action: RingAction) => {
      const result = stepRing(ringRef.current, action)
      ringRef.current = result.ring
      setRingState(result.ring)
      applyOutcomes(result.outcomes)
    },
    [applyOutcomes],
  )

  const shake = useCallback(() => {
    setShaking(true)
    window.setTimeout(() => setShaking(false), SHAKE_MS)
  }, [])

  /* ---------- derived ---------- */
  const hintTexts = useMemo(() => (hints ?? []).map((h) => hintMessage(h, chiefName)), [hints, chiefName])
  const threads = useMemo(() => buildThreads([...entries, ...hintTexts], store, unknownName), [entries, hintTexts, store, unknownName])
  const calls = useMemo(() => callsNewestFirst(entries), [entries])
  const unread = threads.reduce((n, th) => n + th.unread, 0)
  const missed = missedUnseen(entries, store)
  const ringingNow = ring.current !== null
  const time = useMemo(() => new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' }), [i18n.language])
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }), [i18n.language])
  const at = useCallback((iso: string) => time.format(new Date(iso)), [time])

  /* ---------- live events ---------- */
  // What a new entry does to the phone: announce it, ring for a call, or banner a message and open it shortly.
  const arrive = useCallback(
    (entries: PhoneEntry[]) => {
      setOpen(true)
      setLowering(false)
      for (const entry of entries) {
        const b = bannerOf(entry, unknownName)
        setAnnounce(
          b.kind === 'call'
            ? t('display.phone.announceCall', { name: b.who.name })
            : b.kind === 'text'
              ? t('display.phone.announceMessage', { name: b.who.name, text: b.text })
              : b.kind === 'voiceNote'
                ? t('display.phone.announceVoice', { name: b.who.name })
                : t('display.phone.announceImage', { name: b.who.name }),
        )
        if (entry.type === 'call') {
          dispatchRing({ type: 'incoming', number: entry.number, now: Date.now() })
          continue
        }
        setBanner(b)
        shake()
        vibrate(200)
        window.clearTimeout(autoOpen.current)
        autoOpen.current = window.setTimeout(() => {
          const current = screenRef.current
          if (current.name === 'call' && current.mode !== 'replay') return // a call comes first
          autoGo({ name: 'messages', thread: b.who.key })
          setBanner(null)
        }, AUTO_OPEN_MS)
      }
    },
    [unknownName, t, dispatchRing, shake, autoGo],
  )

  // The stream announces an entry before the refetch delivers it, so a live event is a credit that the next
  // new entry spends. A credit nobody spends within a moment lapses: a later replay is not live.
  const seen = useRef<{ max: number | null; signal: number; credit: number; since: number }>({ max: null, signal: 0, credit: 0, since: 0 })
  // Entries that arrived while the wall belonged to something else (a tape moment, a character opened full size).
  const held = useRef<PhoneEntry[]>([])
  const suspendedRef = useRef(suspended)
  suspendedRef.current = suspended
  useEffect(() => {
    if (!data) return
    const state = seen.current
    const max = data.at(-1)?.number ?? 0
    // Everything held the first time we read is "read": only live arrivals are unread.
    if (storeRef.current.baseline === null) updateStore((s) => ({ ...s, baseline: max }))
    const now = Date.now()
    if (signal.count > state.signal) {
      state.credit += signal.count - state.signal
      state.since = now
    }
    state.signal = signal.count
    if (state.max === null || now - state.since > LIVE_CREDIT_MS) state.credit = 0
    const fresh = freshEntries(state.max, data, state.credit > 0, new Set(signal.numbers))
    state.max = max
    state.credit = Math.max(0, state.credit - fresh.length)
    if (fresh.length === 0) return
    // The phone waits for the hint or the stage change to finish: no banner, no ring, no rise on top of it.
    if (suspendedRef.current) held.current.push(...fresh)
    else arrive(fresh)
  }, [data, signal.count, signal.numbers, updateStore, arrive])
  // A revealed hint is a text like any other: a live reveal is a credit that the next new hint message spends.
  const seenHints = useRef<{ max: number | null; signal: number; credit: number; since: number }>({ max: null, signal: 0, credit: 0, since: 0 })
  useEffect(() => {
    if (!hints) return
    const state = seenHints.current
    const max = hintTexts.at(-1)?.number ?? 0
    // Hints held the first time the wall reads them are "read": only live reveals are unread.
    if (storeRef.current.hintBaseline === null) updateStore((s) => ({ ...s, hintBaseline: max }))
    const now = Date.now()
    if (hintSignal > state.signal) {
      state.credit += hintSignal - state.signal
      state.since = now
    }
    state.signal = hintSignal
    if (state.max === null || now - state.since > LIVE_CREDIT_MS) state.credit = 0
    const fresh = freshEntries(state.max, hintTexts, state.credit > 0)
    state.max = Math.max(state.max ?? 0, max)
    state.credit = Math.max(0, state.credit - fresh.length)
    if (fresh.length === 0) return
    if (suspendedRef.current) held.current.push(...fresh)
    else arrive(fresh)
  }, [hints, hintTexts, hintSignal, updateStore, arrive])
  // When the wall is free again, what arrived meanwhile comes in, in order.
  useEffect(() => {
    if (suspended || held.current.length === 0) return
    const waiting = held.current
    held.current = []
    arrive(waiting)
  }, [suspended, arrive])
  useEffect(() => () => window.clearTimeout(autoOpen.current), [])

  useEffect(() => {
    if (!banner) return
    const id = window.setTimeout(() => setBanner(null), BANNER_MS)
    return () => window.clearTimeout(id)
  }, [banner])

  /* ---------- ringing ---------- */
  // The screen follows the queue: a ringing call is on screen, an unanswered one clears it.
  useEffect(() => {
    const current = ring.current
    if (current !== null) {
      autoGo((s) => (s.name === 'call' && s.mode === 'incoming' && s.number === current ? s : { name: 'call', number: current, mode: 'incoming' }))
    } else {
      autoGo((s) => (s.name === 'call' && s.mode === 'incoming' ? { name: 'home' } : s))
    }
  }, [ring, autoGo])

  // Time runs out on its own, moment or not.
  useEffect(() => {
    if (!ringingNow) return
    const id = window.setInterval(() => dispatchRing({ type: 'tick', now: Date.now() }), RING_TICK_MS)
    return () => window.clearInterval(id)
  }, [ringingNow, dispatchRing])

  // The ring and the buzz: silent while a tape moment covers the desk.
  useEffect(() => {
    if (!ringingNow || suspended) return
    const stop = sound.startRing()
    vibrate([300, 150, 300])
    const id = window.setInterval(() => vibrate([300, 150, 300]), RING_EVERY_MS)
    return () => {
      stop()
      window.clearInterval(id)
      vibrate(0)
    }
  }, [ringingNow, suspended])

  /* ---------- reading state ---------- */
  const openThread = screen.name === 'messages' ? screen.thread : null
  useEffect(() => {
    if (openThread === null) return
    const thread = threads.find((th) => th.key === openThread)
    if (thread) updateStore((s) => markThreadRead(s, thread))
  }, [openThread, threads, updateStore])
  const inCalls = screen.name === 'calls'
  useEffect(() => {
    if (!inCalls || calls.length === 0) return
    const newest = calls[0].number
    updateStore((s) => (s.callsSeen >= newest ? s : { ...s, callsSeen: newest }))
  }, [inCalls, calls, updateStore])

  /* ---------- idle, clock, focus ---------- */
  // Docked on the wall, the phone hands the d-pad back to the view tabs when it lies down.
  const lieDown = useCallback(() => {
    if (rootRef.current?.closest('.phone')?.contains(document.activeElement)) {
      document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true })
    }
  }, [])
  /** Docked on the wall the phone goes down the way it came up: first the move, then the lock screen. */
  const lower = useCallback(() => {
    setLowering(true)
    lieDown()
  }, [lieDown])
  useEffect(() => {
    if (!lowering) return
    const finish = () => {
      setBanner(null)
      setScreen({ name: 'lock' })
      setLowering(false)
    }
    const ms = rootRef.current ? settleMs(rootRef.current) : 0
    if (ms === 0) return finish()
    const id = window.setTimeout(finish, ms)
    return () => window.clearTimeout(id)
  }, [lowering, setScreen])
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (compact) {
        autoGo(idleScreen)
        return
      }
      // A recording still playing keeps the phone up: the wait starts again.
      if (phoneAudioPlaying()) {
        setActivity((n) => n + 1)
        return
      }
      // On the wall an idle phone goes back to the lock screen and lies down in its column again.
      const next = wallIdleScreen(screenRef.current)
      if (next === screenRef.current) return
      if (next.name === 'lock') lower()
      else {
        setScreen(next)
        lieDown()
      }
    }, compact ? IDLE_RETURN_MS : WALL_IDLE_MS)
    return () => window.clearTimeout(id)
  }, [screen, activity, autoGo, setScreen, compact, lieDown, lower])
  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  const focusFirst = useCallback(() => {
    const root = rootRef.current
    const target = root?.querySelector<HTMLElement>('[data-ph-first]') ?? root?.querySelector<HTMLElement>('button')
    // The wall phone may still be sliding up from below its clipped dock: focusing must not scroll it.
    target?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    focusFirst()
  }, [screen, focusFirst])
  useEffect(() => {
    if (focusTick > 0) focusFirst()
  }, [focusTick, open, focusFirst])

  const awake = ringingNow || banner !== null
  // On the wall the phone lies low in the notebook column and rises while something happens on it.
  const raised = awake || screen.name !== 'lock'
  const inCall = screen.name === 'call' && screen.mode !== 'replay'
  // `up` is what the column shows: a phone on its way down is no longer up, though it still holds its screen.
  const up = raised && !lowering
  const wasUp = useRef(up)
  useEffect(() => {
    if (wasUp.current === up) return
    wasUp.current = up
    const end = beginSpan('phone')
    const id = window.setTimeout(end, PHONE_MOVE_MS)
    return () => {
      window.clearTimeout(id)
      end()
    }
  }, [up])

  /** The `3` circle and the `3` key: unlock the phone, or go back into the one already up. */
  const pickUp = useCallback(() => {
    // A takeover, a card at full size or an open document has the wall.
    if ((suspended && !compact) || document.querySelector('dialog[open]')) return
    setOpen(true)
    // Coming back up mid-descent: the idle wait that sent it down starts again.
    if (lowering) setActivity((n) => n + 1)
    setLowering(false)
    if (screenRef.current.name === 'lock') go({ name: 'home' })
    else setFocusTick((n) => n + 1)
  }, [suspended, compact, go, lowering])

  /** `3` again puts the phone away. A call keeps it up (it only brings focus back); a takeover or dialog has the wall. */
  const toggle = useCallback(() => {
    if (compact || !up || inCall) pickUp()
    else if (!suspended && !document.querySelector('dialog[open]')) lower()
  }, [compact, up, inCall, suspended, pickUp, lower])

  // `3` opens the phone from anywhere (the remote's number key); `P` brings the keyboard to it as it is.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      if (e.key === PHONE_KEY) toggle()
      else if (viewForKey(e.key, views)) {
        // Another view was picked: the phone does not stay up over it, unless there is a call on it.
        if (inCall) return
        if (compact) setOpen(false)
        else if (up) lower()
      } else if (e.key.toLowerCase() === 'p') {
        setOpen(true)
        setFocusTick((n) => n + 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, views, compact, up, inCall, lower])

  const back = () => {
    const to = backFrom(screenRef.current)
    // On the wall the lock screen is what a phone lying down shows: Back from the home screen puts it away.
    if (!compact && to?.name === 'lock') lower()
    else if (to) go(to)
    else if (compact && screenRef.current.name === 'lock') setOpen(false)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    setActivity((n) => n + 1)
    const handled = () => {
      e.preventDefault()
      e.nativeEvent.stopPropagation()
    }
    if (e.key === 'Escape' || e.key === 'Backspace') {
      handled()
      // On the wall, Back on the lock screen puts the phone down and returns to the view tabs.
      if (!compact && screenRef.current.name === 'lock') lieDown()
      else back()
    }
  }

  /* ---------- screens ---------- */
  const callFor = (number: number) => calls.find((c) => c.number === number)
  const endCall = useCallback(() => {
    dispatchRing({ type: 'end', now: Date.now() })
    go({ name: 'calls' })
  }, [dispatchRing, go])

  let view: React.ReactNode
  switch (screen.name) {
    case 'lock':
      view = (
        <PhoneLock
          time={time.format(clock)}
          date={dateFmt.format(clock)}
          threads={threads}
          missed={missed}
          characters={characters}
          onUnlock={() => go({ name: 'home' })}
          onOpenThread={(key) => go({ name: 'messages', thread: key })}
          onOpenCalls={() => go({ name: 'calls' })}
        />
      )
      break
    case 'home':
      view = (
        <PhoneHome
          unread={unread}
          missed={missed}
          onOpenMessages={() => go({ name: 'messages', thread: null })}
          onOpenCalls={() => go({ name: 'calls' })}
        />
      )
      break
    case 'messages':
      view = (
        <PhoneMessages
          threads={threads}
          open={screen.thread}
          characters={characters}
          time={at}
          onOpen={(key) => go({ name: 'messages', thread: key })}
          onBack={back}
        />
      )
      break
    case 'calls':
      view = (
        <PhoneCalls calls={calls} store={store} characters={characters} time={at} onBack={back} onOpenCall={(number) => go({ name: 'call', number, mode: 'replay' })} />
      )
      break
    case 'call': {
      const call = callFor(screen.number)
      view = call ? (
        <PhoneCallScreen
          key={`${call.number}-${screen.mode}`}
          call={call}
          mode={screen.mode}
          characters={characters}
          onAnswer={() => {
            dispatchRing({ type: 'answer' })
            go({ name: 'call', number: call.number, mode: 'playing' })
          }}
          onDecline={() => dispatchRing({ type: 'decline', now: Date.now() })}
          onEnd={screen.mode === 'replay' ? back : endCall}
        />
      ) : null
      break
    }
  }

  const showBanner = banner && !(screen.name === 'messages' && screen.thread === banner.who.key) && screen.name !== 'call'
  // Docked on the wall, a tap on the phone picks it up (the remote reaches it with the arrows). A tap on one of the
  // lock screen's own buttons keeps its action: opening that screen raises the phone anyway.
  const raiseOnTap = (e: React.MouseEvent) => {
    if (compact || up || rootRef.current?.contains(document.activeElement)) return
    if ((e.target as Element).closest('button, a')) return
    e.preventDefault()
    e.stopPropagation()
    go({ name: 'home' })
  }
  const waiting = unread + missed
  const classes = ['ph-device', awake ? 'is-awake' : '', shaking ? 'is-shake' : '', ringingNow ? 'is-ringing' : ''].filter(Boolean).join(' ')

  const device = (
    <div
      className={classes}
      ref={rootRef}
      role="group"
      aria-label={t('display.phone.device')}
      onKeyDown={onKeyDown}
      onPointerDown={() => setActivity((n) => n + 1)}
      onClickCapture={raiseOnTap}
    >
      <span className="ph-side ph-side--power" aria-hidden="true" />
      <span className="ph-side ph-side--vol" aria-hidden="true" />
      {!compact && waiting > 0 && (
        <span className="ph-peek-badge" aria-hidden="true">
          {waiting}
        </span>
      )}
      <div className="ph-frame">
        <div className="ph-screen">
          <PhoneStatusBar time={time.format(clock)} />
          <div className="ph-view">
            {view}
            {phone.isError && (
              <p className="ph-error" role="alert">
                {t('display.phone.error')}
              </p>
            )}
          </div>
          {showBanner && (
            <button
              type="button"
              className="ph-banner"
              onClick={() => {
                setBanner(null)
                go({ name: 'messages', thread: banner.who.key })
              }}
            >
              <span className="ph-banner__app">{t('display.phone.appMessages')}</span>
              <strong>{banner.who.name}</strong>
              <span className="ph-banner__text">
                {banner.kind === 'text' ? banner.text : banner.kind === 'voiceNote' ? t('display.phone.threadPreviewVoice') : t('display.phone.threadPreviewImage')}
              </span>
            </button>
          )}
          <button
            type="button"
            className="ph-homebar"
            aria-label={t('display.phone.goHome')}
            onClick={() => {
              const s = screenRef.current
              if (s.name === 'lock' || (s.name === 'call' && s.mode === 'incoming')) return
              if (s.name === 'call' && s.mode === 'playing') dispatchRing({ type: 'end', now: Date.now() })
              go({ name: 'home' })
            }}
          >
            <span className="ph-homebar__pill" />
          </button>
        </div>
      </div>
      {/* After the screen, so that focusing "the first button" of the phone never lands on it. */}
      {!compact && !up && (
        <button type="button" className="phone-key" onClick={pickUp} aria-label={t('display.phone.openKey')}>
          {PHONE_KEY}
        </button>
      )}
    </div>
  )

  return (
    <section className={`phone${compact ? ' phone--compact' : ''}${up ? ' is-raised' : ''}${suspended && !compact ? ' is-held' : ''}`} aria-label={t('display.phone.region')}>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
      {compact && !open && (
        <button type="button" className={`phone-fab${ringingNow ? ' is-ringing' : ''}`} onClick={() => setOpen(true)} aria-label={t('display.phone.open')}>
          <PhIconChat size="1.6em" />
          {waiting > 0 && (
            <span className="phone-fab__badge" aria-hidden="true">
              {waiting}
            </span>
          )}
        </button>
      )}
      {(!compact || open) && (
        <div className="phone-stage">
          {compact && (
            <button type="button" className="phone-close" onClick={() => setOpen(false)} aria-label={t('display.phone.close')}>
              <PhIconClose size="1.4em" />
            </button>
          )}
          {!compact && up && !inCall && (
            <>
              {/* Tapping the dimmed column puts the phone away too; the labelled button is the way for the remote. */}
              <button type="button" className="phone-backdrop" tabIndex={-1} aria-hidden="true" onClick={lower} />
              <button type="button" className="phone-putaway" onClick={lower} aria-label={t('display.phone.putAway')}>
                <PhIconClose size="1.4em" />
              </button>
            </>
          )}
          {device}
        </div>
      )}
    </section>
  )
}
