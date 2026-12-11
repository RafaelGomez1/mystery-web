import type { PhoneEntry } from '../api/client'

/** Pure logic of the in-game phone: threads, call state, what is fresh, screens and persistence. No React here. */

export type PhoneMessage = Extract<PhoneEntry, { type: 'message' }>
export type PhoneCall = Extract<PhoneEntry, { type: 'call' }>

export const RING_MS = 20_000
export const AUTO_OPEN_MS = 2_000
export const IDLE_RETURN_MS = 30_000
/** Docked on the wall, an untouched phone lies back down sooner: the notebook needs its column back. */
export const WALL_IDLE_MS = 10_000
export const BANNER_MS = 6_000
export const SHAKE_MS = 700
/** How long a live event waits for its entry to arrive before the credit lapses. */
export const LIVE_CREDIT_MS = 15_000

/* ---------- who ---------- */

export type Who = { key: string; name: string; characterId?: string; known: boolean; chief?: boolean }

/* ---------- hints: texts from the Comisario ---------- */

/** A revealed hint, as the wall keeps it: the phone shows it as a text from the Comisario. */
export type ChiefHint = { id: string; stageNumber: number; number: number; text: string; receivedAt: string }
export const CHIEF_KEY = 'chief'
const HINT_PREFIX = 'hint:'
/** Hint messages count from here, so they never collide with the numbers of the phone's own entries. */
const HINT_NUMBER_BASE = 1_000_000

/** The number a hint message takes: stable across reloads, and growing in the order hints are revealed (stage, then hint). */
export const hintMessageNumber = (hint: Pick<ChiefHint, 'stageNumber' | 'number'>): number => HINT_NUMBER_BASE + hint.stageNumber * 100 + hint.number

/** A hint as a phone message, so it travels the same way as any text. `name` is the Comisario's contact name. */
export function hintMessage(hint: ChiefHint, name: string): PhoneMessage {
  return {
    type: 'message',
    number: hintMessageNumber(hint),
    phoneEventId: `${HINT_PREFIX}${hint.id}`,
    receivedAt: hint.receivedAt,
    sender: { type: 'unknown', label: name },
    content: { type: 'text', text: hint.text },
  }
}

/** A sender is a known character (grouped by id) or an unknown number (grouped by its label). */
export function whoOf(entry: PhoneEntry, unknownName: string): Who {
  if (entry.phoneEventId.startsWith(HINT_PREFIX)) {
    const label = entry.type === 'message' && entry.sender.type === 'unknown' ? entry.sender.label.trim() : ''
    return { key: CHIEF_KEY, name: label || unknownName, known: true, chief: true }
  }
  const s = entry.type === 'call' ? entry.caller : entry.sender
  if (s.type === 'known') return { key: `k:${s.characterId}`, name: s.name, characterId: s.characterId, known: true }
  const label = s.label.trim()
  return { key: `u:${label}`, name: label || unknownName, known: false }
}

/* ---------- persisted state (per investigation, this tab only) ---------- */

export type CallStatus = 'answered' | 'missed'
export type PhoneStore = {
  /** Highest entry number held the first time the phone was read: everything up to it counts as read. */
  baseline: number | null
  /** Same as `baseline`, for the Comisario's texts: the hints held when the wall first read them. */
  hintBaseline: number | null
  /** Highest message number read, per thread. */
  read: Record<string, number>
  /** How each live call ended. A call that is not here is "recording available". */
  calls: Record<string, CallStatus>
  /** Highest call number shown while the Calls app was open. */
  callsSeen: number
}

export const emptyStore = (): PhoneStore => ({ baseline: null, hintBaseline: null, read: {}, calls: {}, callsSeen: 0 })

const storeKey = (investigationId: string) => `mystery.phone.${investigationId}`

function isNumberMap(v: unknown): v is Record<string, number> {
  return typeof v === 'object' && v !== null && Object.values(v).every((n) => typeof n === 'number')
}
function isStatusMap(v: unknown): v is Record<string, CallStatus> {
  return typeof v === 'object' && v !== null && Object.values(v).every((s) => s === 'answered' || s === 'missed')
}

/** Reads the stored state; storage that is unavailable, corrupt or shaped wrongly gives a fresh one. */
export function loadStore(investigationId: string): PhoneStore {
  try {
    const raw = JSON.parse(sessionStorage.getItem(storeKey(investigationId)) ?? 'null') as Partial<PhoneStore> | null
    if (!raw || typeof raw !== 'object') return emptyStore()
    return {
      baseline: typeof raw.baseline === 'number' ? raw.baseline : null,
      hintBaseline: typeof raw.hintBaseline === 'number' ? raw.hintBaseline : null,
      read: isNumberMap(raw.read) ? raw.read : {},
      calls: isStatusMap(raw.calls) ? raw.calls : {},
      callsSeen: typeof raw.callsSeen === 'number' ? raw.callsSeen : 0,
    }
  } catch {
    return emptyStore()
  }
}

export function saveStore(investigationId: string, store: PhoneStore): void {
  try {
    sessionStorage.setItem(storeKey(investigationId), JSON.stringify(store))
  } catch {
    /* storage can be unavailable: the state just does not survive a reload */
  }
}

/* ---------- messages ---------- */

export type Thread = { key: string; who: Who; messages: PhoneMessage[]; unread: number; last: PhoneMessage }

export function unreadIn(store: PhoneStore, key: string, messages: PhoneMessage[]): number {
  const baseline = key === CHIEF_KEY ? store.hintBaseline : store.baseline
  const floor = Math.max(baseline ?? Infinity, store.read[key] ?? 0)
  return messages.filter((m) => m.number > floor).length
}

/** Conversations by sender, the one with the newest message first. */
export function buildThreads(entries: PhoneEntry[], store: PhoneStore, unknownName: string): Thread[] {
  const byKey = new Map<string, { who: Who; messages: PhoneMessage[] }>()
  for (const e of entries) {
    if (e.type !== 'message') continue
    const who = whoOf(e, unknownName)
    const thread = byKey.get(who.key)
    if (thread) {
      thread.messages.push(e)
      thread.who = who
    } else byKey.set(who.key, { who, messages: [e] })
  }
  return [...byKey.entries()]
    .map(([key, { who, messages }]) => {
      const sorted = [...messages].sort((a, b) => a.number - b.number)
      return { key, who, messages: sorted, unread: unreadIn(store, key, sorted), last: sorted[sorted.length - 1] }
    })
    .sort((a, b) => Date.parse(b.last.receivedAt) - Date.parse(a.last.receivedAt) || b.last.number - a.last.number)
}

/** One line for a conversation row or a notification: the text, or a word for the media. */
export function previewText(thread: Thread, t: (key: string) => string): string {
  const c = thread.last.content
  return c.type === 'text' ? c.text : c.type === 'voiceNote' ? t('display.phone.threadPreviewVoice') : t('display.phone.threadPreviewImage')
}

export const markThreadRead = (store: PhoneStore, thread: Thread): PhoneStore =>
  thread.unread === 0 && (store.read[thread.key] ?? 0) >= thread.last.number
    ? store
    : { ...store, read: { ...store.read, [thread.key]: thread.last.number } }

/* ---------- calls ---------- */

export type CallView = 'answered' | 'missed' | 'available'

export const callStatus = (store: PhoneStore, number: number): CallView => store.calls[number] ?? 'available'

export const callsNewestFirst = (entries: PhoneEntry[]): PhoneCall[] =>
  entries.filter((e): e is PhoneCall => e.type === 'call').sort((a, b) => b.number - a.number)

/** Missed calls the person has not seen yet: the badge on the Calls icon. */
export const missedUnseen = (entries: PhoneEntry[], store: PhoneStore): number =>
  callsNewestFirst(entries).filter((c) => callStatus(store, c.number) === 'missed' && c.number > store.callsSeen).length

export type Ring = { current: number | null; startedAt: number; inCall: number | null; queue: number[] }
export const idleRing: Ring = { current: null, startedAt: 0, inCall: null, queue: [] }
export type Outcome = { number: number; status: CallStatus }
export type RingAction =
  | { type: 'incoming'; number: number; now: number }
  | { type: 'tick'; now: number }
  | { type: 'answer' }
  | { type: 'decline'; now: number }
  | { type: 'end'; now: number }

/**
 * The call state machine: idle -> ringing -> answered | missed. One call rings or plays at a time; a call
 * that arrives meanwhile waits in the queue and starts its own 20 s ring when it is its turn. A ring that
 * runs out, or is declined, is missed; answering starts the call, which `end` finishes.
 */
export function stepRing(ring: Ring, action: RingAction): { ring: Ring; outcomes: Outcome[] } {
  const promote = (r: Ring, now: number): Ring =>
    r.inCall === null && r.current === null && r.queue.length > 0
      ? { ...r, current: r.queue[0], startedAt: now, queue: r.queue.slice(1) }
      : r
  switch (action.type) {
    case 'incoming': {
      const { number, now } = action
      if (ring.current === number || ring.inCall === number || ring.queue.includes(number)) return { ring, outcomes: [] }
      if (ring.current === null && ring.inCall === null) return { ring: { ...ring, current: number, startedAt: now }, outcomes: [] }
      return { ring: { ...ring, queue: [...ring.queue, number] }, outcomes: [] }
    }
    case 'tick': {
      if (ring.current === null || action.now - ring.startedAt < RING_MS) return { ring, outcomes: [] }
      const missed = { number: ring.current, status: 'missed' as const }
      return { ring: promote({ ...ring, current: null }, action.now), outcomes: [missed] }
    }
    case 'answer':
      if (ring.current === null) return { ring, outcomes: [] }
      return { ring: { ...ring, current: null, inCall: ring.current }, outcomes: [{ number: ring.current, status: 'answered' }] }
    case 'decline': {
      if (ring.current === null) return { ring, outcomes: [] }
      return { ring: promote({ ...ring, current: null }, action.now), outcomes: [{ number: ring.current, status: 'missed' }] }
    }
    case 'end':
      if (ring.inCall === null) return { ring, outcomes: [] }
      return { ring: promote({ ...ring, inCall: null }, action.now), outcomes: [] }
  }
}

/* ---------- what is fresh ---------- */

/**
 * Entries that arrived live since the last read: beyond the last known number, and only when a live
 * (not replayed) phone event came in between. The first read, and a reconnect's replay, are never fresh.
 */
export function freshEntries(lastMax: number | null, entries: PhoneEntry[], liveAdvanced: boolean, liveNumbers?: ReadonlySet<number>): PhoneEntry[] {
  if (lastMax === null || !liveAdvanced) return []
  // When the stream named the entries, only those are live: a replayed entry that lands in the same read stays quiet.
  const named = liveNumbers && liveNumbers.size > 0
  return entries.filter((e) => e.number > lastMax && (!named || liveNumbers.has(e.number)))
}

export type Banner = { number: number; kind: 'text' | 'voiceNote' | 'image' | 'call'; who: Who; text?: string }

export function bannerOf(entry: PhoneEntry, unknownName: string): Banner {
  const who = whoOf(entry, unknownName)
  if (entry.type === 'call') return { number: entry.number, kind: 'call', who }
  const c = entry.content
  return c.type === 'text'
    ? { number: entry.number, kind: 'text', who, text: c.text }
    : { number: entry.number, kind: c.type, who }
}

/* ---------- screens ---------- */

export type Screen =
  | { name: 'lock' }
  | { name: 'home' }
  | { name: 'messages'; thread: string | null }
  | { name: 'calls' }
  | { name: 'call'; number: number; mode: 'incoming' | 'playing' | 'replay' }

/** Where Back goes. An incoming call has no Back: it is answered or declined. The lock screen is the end. */
export function backFrom(screen: Screen): Screen | null {
  switch (screen.name) {
    case 'lock':
      return null
    case 'home':
      return { name: 'lock' }
    case 'messages':
      return screen.thread === null ? { name: 'home' } : { name: 'messages', thread: null }
    case 'calls':
      return { name: 'home' }
    case 'call':
      return screen.mode === 'incoming' ? null : { name: 'calls' }
  }
}

/** Idle return: from an app (not a call in progress) the phone goes back to the home screen. */
export const idleScreen = (screen: Screen): Screen =>
  screen.name === 'messages' || screen.name === 'calls' || (screen.name === 'call' && screen.mode === 'replay') ? { name: 'home' } : screen

/**
 * On the wall the phone lies docked, so an idle phone goes all the way back to the lock screen and lies down
 * again. Only a call that is ringing or being played keeps it up.
 */
export const wallIdleScreen = (screen: Screen): Screen =>
  screen.name === 'call' && screen.mode !== 'replay' ? screen : screen.name === 'lock' ? screen : { name: 'lock' }

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
