import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE_RETURN_MS, INPUT_GRACE_MS, PEEK_MS, type ViewId } from './displayModel'
import { useDisplayView } from './useDisplayView'

describe('useDisplayView', () => {
  beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
  afterEach(() => vi.useRealTimers())

  it('starts on the board and switches by hand', () => {
    const { result } = renderHook(() => useDisplayView())
    expect(result.current.view).toBe('board')
    act(() => result.current.select('evidences'))
    expect(result.current.view).toBe('evidences')
  })

  it('returns to the board after 60 seconds idle, and each input restarts the clock', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.select('evidences'))
    act(() => void vi.advanceTimersByTime(IDLE_RETURN_MS - 1000))
    act(() => result.current.touch())
    act(() => void vi.advanceTimersByTime(IDLE_RETURN_MS - 1000))
    expect(result.current.view).toBe('evidences')
    act(() => void vi.advanceTimersByTime(1000))
    expect(result.current.view).toBe('board')
  })

  it('does not return while an evidence is open', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.select('evidences'))
    act(() => result.current.setEvidenceOpen(true))
    act(() => void vi.advanceTimersByTime(IDLE_RETURN_MS * 2))
    expect(result.current.view).toBe('evidences')
    act(() => result.current.setEvidenceOpen(false))
    act(() => void vi.advanceTimersByTime(IDLE_RETURN_MS))
    expect(result.current.view).toBe('board')
  })

  it('plays the unlock moment over the evidences, shows them for 6 seconds after it, then returns', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    expect(result.current.view).toBe('evidences')
    expect(result.current.moment?.kind).toBe('unlock')
    // However long the moments take, the peek is counted from their end.
    act(() => void vi.advanceTimersByTime(PEEK_MS * 3))
    expect(result.current.view).toBe('evidences')
    act(() => result.current.endMoment())
    expect(result.current.moment).toBeNull()
    act(() => void vi.advanceTimersByTime(PEEK_MS - 1))
    expect(result.current.view).toBe('evidences')
    act(() => void vi.advanceTimersByTime(1))
    expect(result.current.view).toBe('board')
  })

  it('plays moments one at a time, in order, each with its own id', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
    const first = result.current.moment
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    // The unlock waits behind the solution instead of cutting it short.
    expect(result.current.moment).toEqual(first)
    expect(result.current.momentPending).toBe(true)
    act(() => result.current.endMoment())
    expect(result.current.moment?.kind).toBe('unlock')
    expect(result.current.moment?.id).not.toBe(first?.id)
    expect(result.current.momentPending).toBe(false)
    act(() => result.current.endMoment())
    expect(result.current.moment).toBeNull()
  })

  it('lets the accusation cut in and clear the line', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    act(() => result.current.react({ type: 'accusation.started', replayed: false }))
    expect(result.current.moment?.kind).toBe('accusation')
    act(() => result.current.endMoment())
    expect(result.current.moment).toBeNull()
  })

  it('runs a callback only once every moment, queued or waiting for the controller, is over', () => {
    const { result } = renderHook(() => useDisplayView())
    const run = vi.fn()
    act(() => result.current.touch())
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    // Held back by the controller grace: no moment yet, but one is coming.
    expect(result.current.moment).toBeNull()
    expect(result.current.momentPending).toBe(true)
    act(() => result.current.whenCalm(run))
    expect(run).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(INPUT_GRACE_MS))
    expect(result.current.moment?.kind).toBe('unlock')
    expect(run).not.toHaveBeenCalled()
    act(() => result.current.endMoment())
    expect(run).toHaveBeenCalledOnce()
    act(() => result.current.whenCalm(run))
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('does not drag the room back if someone chose a view meanwhile', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    act(() => result.current.select('evidences'))
    act(() => void vi.advanceTimersByTime(PEEK_MS))
    expect(result.current.view).toBe('evidences')
  })

  describe('the view found by a moment', () => {
    const unlocked = { type: 'stage.unlocked', replayed: false }

    it('stays on the wall until the moment covers it', () => {
      const { result } = renderHook(() => useDisplayView())
      act(() => result.current.react(unlocked))
      expect(result.current).toMatchObject({ view: 'evidences', shown: 'board' })
      act(() => result.current.uncover())
      expect(result.current.shown).toBe('evidences')
    })

    it('stays through a moment it has to wait behind', () => {
      const { result } = renderHook(() => useDisplayView())
      act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
      act(() => result.current.react(unlocked))
      act(() => result.current.endMoment())
      expect(result.current.moment?.kind).toBe('unlock')
      expect(result.current.shown).toBe('board')
    })

    it('gives way when the moment ends without covering it, and to a view picked by hand', () => {
      const { result } = renderHook(() => useDisplayView())
      act(() => result.current.react(unlocked))
      act(() => result.current.endMoment())
      expect(result.current.shown).toBe('evidences')
      act(() => result.current.react({ type: 'accusation.started', replayed: false }))
      expect(result.current.shown).toBe('evidences')
      act(() => result.current.select('board'))
      expect(result.current.shown).toBe('board')
    })

    it('is the one on the wall when a moment held back by the controller starts, not when it arrived', () => {
      const { result } = renderHook(() => useDisplayView('accusation'))
      act(() => result.current.touch())
      act(() => result.current.react(unlocked))
      act(() => result.current.select('board'))
      expect(result.current.shown).toBe('board')
      act(() => void vi.advanceTimersByTime(INPUT_GRACE_MS))
      expect(result.current.moment?.kind).toBe('unlock')
      expect(result.current.shown).toBe('board')
    })
  })

  it('ignores replayed events', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.unlocked', replayed: true }))
    act(() => void vi.advanceTimersByTime(20_000))
    expect(result.current.moment).toBeNull()
  })

  it('stays on the board when the idle clock fires there', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.touch())
    act(() => void vi.advanceTimersByTime(IDLE_RETURN_MS * 2))
    expect(result.current.view).toBe('board')
  })

  it('plays the solution moment and ignores unrelated events', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
    expect(result.current.moment?.kind).toBe('solution')
    expect(result.current.view).toBe('board')
    act(() => result.current.react({ type: 'member.joined', replayed: false }))
    expect(result.current.moment?.kind).toBe('solution')
  })

  describe('accusation', () => {
    it('moves to the accusation view at once, even right after input, and stays there', () => {
      const { result } = renderHook(() => useDisplayView('accusation'))
      act(() => result.current.select('evidences'))
      act(() => result.current.react({ type: 'accusation.failed', replayed: false }))
      expect(result.current.view).toBe('accusation')
      act(() => void vi.advanceTimersByTime(PEEK_MS * 3))
      expect(result.current.view).toBe('accusation')
      })

    it('cancels a peek that was queued behind the controller grace', () => {
      const { result } = renderHook(() => useDisplayView('accusation'))
      act(() => result.current.touch())
      act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
      act(() => result.current.react({ type: 'accusation.started', replayed: false }))
      act(() => void vi.advanceTimersByTime(30_000))
      expect(result.current.view).toBe('accusation')
      })

    it('returns to the accusation view, not the board, after idling elsewhere', () => {
      const { result } = renderHook(() => useDisplayView('accusation'))
      act(() => result.current.select('board'))
      act(() => void vi.advanceTimersByTime(IDLE_RETURN_MS))
      expect(result.current.view).toBe('accusation')
    })

    it('rests on the new home when the accusation opens from the board, but not from the evidences', () => {
      const { result, rerender } = renderHook(({ home }) => useDisplayView(home), { initialProps: { home: 'board' as ViewId } })
      rerender({ home: 'accusation' })
      expect(result.current.view).toBe('accusation')
      act(() => result.current.select('evidences'))
      rerender({ home: 'board' })
      expect(result.current.view).toBe('evidences')
    })
  })
})
