import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXED_MS, PACE, toMap, typingMs, type NoteMap } from './noteStage'
import { ARM_MS, useNoteStage } from './useNoteStage'

const note = (id: string, text = id) => ({ id, text })
const map = (...texts: [string, string][]) => toMap([{ id: 'c1', notes: texts.map(([id, text]) => note(id, text)) }], [])

// Three-letter notes: the shortest writing time.
const ADD_MS = PACE * (FIXED_MS.postit.add + typingMs('two'))
const EDIT_MS = PACE * (FIXED_MS.postit.edit + 600 + typingMs('TWO'))
const REMOVE_MS = PACE * FIXED_MS.postit.remove

type Props = { ready: boolean; source: NoteMap; liveSignal: number; reduced: boolean }
const start = (over: Partial<Props> = {}) => {
  const onJob = vi.fn()
  const initial: Props = { ready: true, source: map(['a', 'one']), liveSignal: 0, reduced: false, ...over }
  const hook = renderHook((p: Props) => useNoteStage({ ...p, onJob }), { initialProps: initial })
  return { ...hook, onJob, initial }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useNoteStage', () => {
  it('shows the first complete read at once, with nothing animating', () => {
    const { result } = start()
    expect(result.current.notes.c1).toEqual([note('a', 'one')])
    expect(result.current.phases).toEqual({})
  })

  it('does nothing until the board and the characters are read', () => {
    const { result, rerender, initial } = start({ ready: false, source: map() })
    rerender({ ...initial, ready: false, source: map(['a', 'x']) })
    expect(result.current.phases).toEqual({})
  })

  it('places a change at once when no live event announced it (a reconnect or a replay)', () => {
    const { result, rerender, initial, onJob } = start()
    rerender({ ...initial, source: map(['a', 'one'], ['b', 'two']) })
    expect(result.current.notes.c1.map((n) => n.id)).toEqual(['a', 'b'])
    expect(result.current.phases).toEqual({})
    expect(onJob).not.toHaveBeenCalled()
  })

  it('writes a note in after a live event, then settles', () => {
    const { result, rerender, initial, onJob } = start()
    rerender({ ...initial, liveSignal: 1 })
    rerender({ ...initial, liveSignal: 1, source: map(['a', 'one'], ['b', 'two']) })
    expect(result.current.phases.b).toMatchObject({ kind: 'add', ms: ADD_MS, typeMs: PACE * typingMs('two'), eraseMs: 0 })
    expect(onJob).toHaveBeenCalledWith(expect.objectContaining({ kind: 'add' }), { ms: ADD_MS, typeMs: PACE * typingMs('two'), eraseMs: 0 })
    act(() => void vi.advanceTimersByTime(ADD_MS))
    expect(result.current.phases).toEqual({})
    expect(result.current.notes.c1.map((n) => n.id)).toEqual(['a', 'b'])
  })

  it('plays a burst one note at a time, in order, and ends equal to the source', () => {
    const { result, rerender, initial } = start({ source: map() })
    rerender({ ...initial, source: map(), liveSignal: 2 })
    rerender({ ...initial, liveSignal: 2, source: map(['a', 'one'], ['b', 'two']) })
    expect(Object.keys(result.current.phases)).toEqual(['a'])
    act(() => void vi.advanceTimersByTime(ADD_MS))
    expect(Object.keys(result.current.phases)).toEqual(['b'])
    act(() => void vi.advanceTimersByTime(ADD_MS))
    expect(result.current.phases).toEqual({})
    expect(result.current.notes.c1).toHaveLength(2)
  })

  it('crosses out an edit and throws a removal away', () => {
    const { result, rerender, initial } = start({ source: map(['a', 'one'], ['b', 'two']) })
    rerender({ ...initial, source: map(['a', 'one'], ['b', 'two']), liveSignal: 1 })
    rerender({ ...initial, liveSignal: 1, source: map(['b', 'TWO']) })
    expect(result.current.phases.a.kind).toBe('remove')
    expect(result.current.notes.c1.map((n) => n.id)).toEqual(['a', 'b'])
    act(() => void vi.advanceTimersByTime(REMOVE_MS))
    expect(result.current.notes.c1.map((n) => n.id)).toEqual(['b'])
    expect(result.current.phases.b).toMatchObject({ kind: 'edit', oldText: 'two', ms: EDIT_MS })
    act(() => void vi.advanceTimersByTime(EDIT_MS))
    expect(result.current.phases).toEqual({})
    expect(result.current.notes.c1).toEqual([note('b', 'TWO')])
  })

  it('goes quickly under reduced motion', () => {
    const { result, rerender, initial } = start({ reduced: true })
    rerender({ ...initial, reduced: true, liveSignal: 1 })
    rerender({ ...initial, reduced: true, liveSignal: 1, source: map(['a', 'one'], ['b', 'two']) })
    expect(result.current.phases.b.ms).toBe(350)
  })

  it('stops expecting a change once the live event is old', () => {
    const { result, rerender, initial, onJob } = start()
    rerender({ ...initial, liveSignal: 1 })
    act(() => void vi.advanceTimersByTime(ARM_MS + 1))
    rerender({ ...initial, liveSignal: 1, source: map(['a', 'one'], ['b', 'two']) })
    expect(result.current.phases).toEqual({})
    expect(result.current.notes.c1).toHaveLength(2)
    expect(onJob).not.toHaveBeenCalled()
  })

  it('a read that changes nothing leaves the stage alone', () => {
    const { result, rerender, initial } = start()
    rerender({ ...initial, liveSignal: 1 })
    rerender({ ...initial, liveSignal: 1, source: map(['a', 'one']) })
    expect(result.current.phases).toEqual({})
  })

  it('places a late, unannounced read at once, even after an animation has played', () => {
    const { result, rerender, initial } = start()
    rerender({ ...initial, liveSignal: 1 })
    rerender({ ...initial, liveSignal: 1, source: map(['a', 'one'], ['b', 'two']) })
    act(() => void vi.advanceTimersByTime(ARM_MS + 1))
    rerender({ ...initial, liveSignal: 1, source: map(['a', 'one'], ['b', 'two'], ['c', 'three']) })
    expect(result.current.phases).toEqual({})
    expect(result.current.notes.c1).toHaveLength(3)
  })
})
