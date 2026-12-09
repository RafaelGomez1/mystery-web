import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PhoneEntry } from '../api/client'
import {
  RING_MS,
  backFrom,
  bannerOf,
  buildThreads,
  callStatus,
  callsNewestFirst,
  emptyStore,
  formatClock,
  freshEntries,
  hintMessage,
  hintMessageNumber,
  idleRing,
  idleScreen,
  loadStore,
  markThreadRead,
  missedUnseen,
  saveStore,
  stepRing,
  unreadIn,
  whoOf,
  type Ring,
  type Screen,
} from './phoneModel'

const at = '2026-12-06T10:00:00Z'
const elvira = { type: 'known', characterId: 'c1', name: 'Elvira' }
const text = (number: number, sender: object, t = 'hola') =>
  ({ type: 'message', number, phoneEventId: `p${number}`, receivedAt: at, sender, content: { type: 'text', text: t } }) as unknown as PhoneEntry
const media = (number: number, content: object, sender: object = elvira) =>
  ({ type: 'message', number, phoneEventId: `p${number}`, receivedAt: at, sender, content }) as unknown as PhoneEntry
const call = (number: number, caller: object = elvira) =>
  ({ type: 'call', number, phoneEventId: `p${number}`, receivedAt: at, caller, recording: 'k', audioUrl: 'u' }) as unknown as PhoneEntry

afterEach(() => sessionStorage.clear())

describe('whoOf', () => {
  it('groups known senders by character and unknown ones by label', () => {
    expect(whoOf(text(1, elvira), '?')).toEqual({ key: 'k:c1', name: 'Elvira', characterId: 'c1', known: true })
    expect(whoOf(call(2), '?')).toMatchObject({ key: 'k:c1' })
    expect(whoOf(text(3, { type: 'unknown', label: ' Anónimo ' }), '?')).toEqual({ key: 'u:Anónimo', name: 'Anónimo', known: false })
    expect(whoOf(text(4, { type: 'unknown', label: '' }), 'Número desconocido')).toMatchObject({ key: 'u:', name: 'Número desconocido' })
  })
})

describe('store', () => {
  it('round-trips per investigation', () => {
    const store = { ...emptyStore(), baseline: 3, read: { 'k:c1': 2 }, calls: { 5: 'missed' as const }, callsSeen: 4 }
    saveStore('inv-1', store)
    expect(loadStore('inv-1')).toEqual(store)
    expect(loadStore('inv-2')).toEqual(emptyStore())
  })

  it('starts fresh from corrupt, empty or wrongly shaped storage', () => {
    sessionStorage.setItem('mystery.phone.a', '{nope')
    expect(loadStore('a')).toEqual(emptyStore())
    sessionStorage.setItem('mystery.phone.b', 'null')
    expect(loadStore('b')).toEqual(emptyStore())
    sessionStorage.setItem('mystery.phone.c', JSON.stringify({ baseline: 'x', read: { a: 'x' }, calls: { 1: 'weird' }, callsSeen: 'y' }))
    expect(loadStore('c')).toEqual(emptyStore())
    sessionStorage.setItem('mystery.phone.d', JSON.stringify({ read: null, calls: null }))
    expect(loadStore('d')).toEqual(emptyStore())
  })

  it('survives storage that throws', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    expect(loadStore('x')).toEqual(emptyStore())
    expect(() => saveStore('x', emptyStore())).not.toThrow()
    get.mockRestore()
    set.mockRestore()
  })
})

describe('threads', () => {
  const unknown = { type: 'unknown', label: 'Anónimo' }
  const entries = [text(1, elvira, 'a'), text(2, unknown, 'b'), call(3), media(4, { type: 'voiceNote', key: 'k', audioUrl: 'u' }), text(5, unknown, 'c')]

  it('groups messages by sender, newest conversation first, calls left out', () => {
    const threads = buildThreads(entries, emptyStore(), '?')
    expect(threads.map((t) => t.key)).toEqual(['u:Anónimo', 'k:c1'])
    expect(threads[1].messages.map((m) => m.number)).toEqual([1, 4])
    expect(threads[0].last.number).toBe(5)
  })

  it('counts unread above the baseline and the per-thread read mark', () => {
    // Nothing is unread until a baseline exists... and then only newer messages are.
    expect(buildThreads(entries, { ...emptyStore(), baseline: 2 }, '?').map((t) => t.unread)).toEqual([1, 1])
    expect(buildThreads(entries, { ...emptyStore(), baseline: 2, read: { 'u:Anónimo': 5 } }, '?').map((t) => t.unread)).toEqual([0, 1])
    expect(unreadIn(emptyStore(), 'k:c1', [text(1, elvira) as never])).toBe(0)
  })

  it('marks a thread read only when that changes something', () => {
    const [thread] = buildThreads(entries, { ...emptyStore(), baseline: 0 }, '?')
    const read = markThreadRead({ ...emptyStore(), baseline: 0 }, thread)
    expect(read.read['u:Anónimo']).toBe(5)
    expect(markThreadRead(read, { ...thread, unread: 0 })).toBe(read)
  })
})

describe('calls', () => {
  it('lists calls newest first and reads their status', () => {
    const entries = [call(1), text(2, elvira), call(3)]
    expect(callsNewestFirst(entries).map((c) => c.number)).toEqual([3, 1])
    const store = { ...emptyStore(), calls: { 3: 'missed' as const, 1: 'answered' as const } }
    expect(callStatus(store, 3)).toBe('missed')
    expect(callStatus(store, 1)).toBe('answered')
    expect(callStatus(store, 9)).toBe('available')
  })

  it('counts missed calls not yet seen in the Calls app', () => {
    const entries = [call(1), call(3)]
    const store = { ...emptyStore(), calls: { 1: 'missed' as const, 3: 'missed' as const }, callsSeen: 1 }
    expect(missedUnseen(entries, store)).toBe(1)
    expect(missedUnseen(entries, { ...store, callsSeen: 3 })).toBe(0)
  })
})

describe('stepRing', () => {
  const t0 = 1_000
  const ringing = (n: number, now = t0): Ring => stepRing(idleRing, { type: 'incoming', number: n, now }).ring

  it('rings a call that arrives while idle', () => {
    expect(ringing(2)).toMatchObject({ current: 2, startedAt: t0, inCall: null, queue: [] })
  })

  it('ignores a call it already holds', () => {
    const r = ringing(2)
    expect(stepRing(r, { type: 'incoming', number: 2, now: t0 + 1 }).ring).toBe(r)
    const q = stepRing(r, { type: 'incoming', number: 3, now: t0 + 1 }).ring
    expect(stepRing(q, { type: 'incoming', number: 3, now: t0 + 2 }).ring).toBe(q)
    const inCall = stepRing(r, { type: 'answer' }).ring
    expect(stepRing(inCall, { type: 'incoming', number: 2, now: t0 + 3 }).ring).toBe(inCall)
  })

  it('misses a ring that runs out, only once the window has passed', () => {
    const r = ringing(2)
    expect(stepRing(r, { type: 'tick', now: t0 + RING_MS - 1 })).toEqual({ ring: r, outcomes: [] })
    const done = stepRing(r, { type: 'tick', now: t0 + RING_MS })
    expect(done.outcomes).toEqual([{ number: 2, status: 'missed' }])
    expect(done.ring.current).toBeNull()
    expect(stepRing(idleRing, { type: 'tick', now: 1e9 }).outcomes).toEqual([])
  })

  it('queues a second call, marks the first missed on timeout, then rings the second with a fresh window', () => {
    const first = ringing(2)
    const queued = stepRing(first, { type: 'incoming', number: 3, now: t0 + 5_000 }).ring
    expect(queued).toMatchObject({ current: 2, queue: [3] })
    const next = stepRing(queued, { type: 'tick', now: t0 + RING_MS })
    expect(next.outcomes).toEqual([{ number: 2, status: 'missed' }])
    expect(next.ring).toMatchObject({ current: 3, startedAt: t0 + RING_MS, queue: [] })
  })

  it('answers, holds later calls while the call plays, and rings them when it ends', () => {
    const answered = stepRing(ringing(2), { type: 'answer' })
    expect(answered.outcomes).toEqual([{ number: 2, status: 'answered' }])
    expect(answered.ring).toMatchObject({ current: null, inCall: 2 })
    const waiting = stepRing(answered.ring, { type: 'incoming', number: 3, now: t0 + 9 }).ring
    expect(waiting).toMatchObject({ inCall: 2, queue: [3] })
    const ended = stepRing(waiting, { type: 'end', now: t0 + 30_000 })
    expect(ended.ring).toMatchObject({ inCall: null, current: 3, startedAt: t0 + 30_000 })
    expect(stepRing(idleRing, { type: 'end', now: 1 }).ring).toBe(idleRing)
    expect(stepRing(idleRing, { type: 'answer' }).outcomes).toEqual([])
  })

  it('treats a declined call as missed and moves on to the queue', () => {
    const queued = stepRing(ringing(2), { type: 'incoming', number: 3, now: t0 + 1 }).ring
    const declined = stepRing(queued, { type: 'decline', now: t0 + 2 })
    expect(declined.outcomes).toEqual([{ number: 2, status: 'missed' }])
    expect(declined.ring).toMatchObject({ current: 3, startedAt: t0 + 2 })
    expect(stepRing(idleRing, { type: 'decline', now: 1 }).outcomes).toEqual([])
  })
})

describe('freshEntries', () => {
  const all = [text(1, elvira), text(2, elvira), call(3)]
  it('is empty on the first read and without a live event', () => {
    expect(freshEntries(null, all, true)).toEqual([])
    expect(freshEntries(1, all, false)).toEqual([])
  })
  it('returns what is beyond the last number when a live event came', () => {
    expect(freshEntries(1, all, true).map((e) => e.number)).toEqual([2, 3])
    expect(freshEntries(3, all, true)).toEqual([])
    // A replayed entry in the same read stays quiet when the stream named the live one.
    expect(freshEntries(1, all, true, new Set([3])).map((e) => e.number)).toEqual([3])
    expect(freshEntries(1, all, true, new Set()).map((e) => e.number)).toEqual([2, 3])
  })
})

describe('bannerOf', () => {
  it('describes each kind of entry', () => {
    expect(bannerOf(text(1, elvira, 'hola'), '?')).toMatchObject({ kind: 'text', text: 'hola' })
    expect(bannerOf(media(2, { type: 'voiceNote', key: 'k', audioUrl: 'u' }), '?')).toMatchObject({ kind: 'voiceNote' })
    expect(bannerOf(media(3, { type: 'image', key: 'k' }), '?')).toMatchObject({ kind: 'image' })
    expect(bannerOf(call(4), '?')).toMatchObject({ kind: 'call', number: 4 })
  })
})

describe('screens', () => {
  it('knows where Back goes', () => {
    const cases: [Screen, Screen | null][] = [
      [{ name: 'lock' }, null],
      [{ name: 'home' }, { name: 'lock' }],
      [{ name: 'messages', thread: null }, { name: 'home' }],
      [{ name: 'messages', thread: 'k:c1' }, { name: 'messages', thread: null }],
      [{ name: 'calls' }, { name: 'home' }],
      [{ name: 'call', number: 1, mode: 'incoming' }, null],
      [{ name: 'call', number: 1, mode: 'replay' }, { name: 'calls' }],
      [{ name: 'call', number: 1, mode: 'playing' }, { name: 'calls' }],
    ]
    for (const [from, to] of cases) expect(backFrom(from)).toEqual(to)
  })

  it('goes home when idle, except on the lock screen, home itself and a live call', () => {
    expect(idleScreen({ name: 'messages', thread: 'k:c1' })).toEqual({ name: 'home' })
    expect(idleScreen({ name: 'calls' })).toEqual({ name: 'home' })
    expect(idleScreen({ name: 'call', number: 1, mode: 'replay' })).toEqual({ name: 'home' })
    const keep: Screen[] = [{ name: 'lock' }, { name: 'home' }, { name: 'call', number: 1, mode: 'incoming' }, { name: 'call', number: 1, mode: 'playing' }]
    for (const s of keep) expect(idleScreen(s)).toBe(s)
  })
})

describe('formatClock', () => {
  it('prints minutes and seconds, never negative', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(65.9)).toBe('1:05')
    expect(formatClock(-3)).toBe('0:00')
  })
})

describe('hints as texts from the Comisario', () => {
  const hint = { id: 'h1', stageNumber: 1, number: 2, text: 'Mira la hora.', receivedAt: at }

  it('turns a hint into a text message from one Comisario thread, whatever its stage', () => {
    const message = hintMessage(hint, 'Comisario')
    expect(message).toMatchObject({ type: 'message', content: { type: 'text', text: 'Mira la hora.' }, receivedAt: at })
    expect(whoOf(message, '?')).toEqual({ key: 'chief', name: 'Comisario', known: true, chief: true })
    expect(whoOf(hintMessage({ ...hint, stageNumber: 2 }, 'Comisario'), '?').key).toBe('chief')
  })

  it('numbers hints by stage and then hint, clear of the phone entries', () => {
    expect(hintMessageNumber(hint)).toBeGreaterThan(1_000)
    expect(hintMessageNumber({ stageNumber: 1, number: 3 })).toBeLessThan(hintMessageNumber({ stageNumber: 2, number: 1 }))
  })

  it('counts a hint as unread only past the hints held on the first read', () => {
    const [one, two] = [hint, { ...hint, id: 'h2', number: 3 }].map((h) => hintMessage(h, 'Comisario'))
    const held = { ...emptyStore(), baseline: 5, hintBaseline: one.number }
    const [thread] = buildThreads([one, two], held, '?')
    expect(thread.unread).toBe(1)
    expect(unreadIn({ ...held, hintBaseline: null }, 'chief', [one, two])).toBe(0)
    expect(markThreadRead(held, thread).read.chief).toBe(two.number)
  })

  it('lists the newest conversation first by time, not by number', () => {
    const chief = hintMessage({ ...hint, receivedAt: '2026-12-06T10:05:00Z' }, 'Comisario')
    const threads = buildThreads([text(9, elvira), chief], emptyStore(), '?')
    expect(threads.map((t) => t.key)).toEqual(['chief', 'k:c1'])
  })

  it('keeps and restores the hint baseline in storage', () => {
    saveStore('inv', { ...emptyStore(), hintBaseline: 42 })
    expect(loadStore('inv').hintBaseline).toBe(42)
    sessionStorage.setItem('mystery.phone.inv', JSON.stringify({ baseline: 1 }))
    expect(loadStore('inv').hintBaseline).toBeNull()
  })
})
