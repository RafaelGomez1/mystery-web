import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE_RETURN_MS, MOMENT_MS, TAKEOVER_MS, type ViewId } from './displayModel'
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

  it('takes over for a hint until it is dismissed', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.hintRevealed', replayed: false }))
    expect(result.current.takeover).toBe('hint')
    act(() => result.current.dismissTakeover())
    expect(result.current.takeover).toBeNull()
  })

  it('plays the unlock moment over the evidences, shows them for 6 seconds after it, then returns', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    expect(result.current.view).toBe('evidences')
    expect(result.current.moment?.kind).toBe('unlock')
    act(() => result.current.endMoment())
    expect(result.current.moment).toBeNull()
    act(() => void vi.advanceTimersByTime(TAKEOVER_MS + MOMENT_MS.unlock - 1))
    expect(result.current.view).toBe('evidences')
    act(() => void vi.advanceTimersByTime(1))
    expect(result.current.view).toBe('board')
  })

  it('holds a hint revealed during a moment until the moment ends', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
    act(() => result.current.react({ type: 'stage.hintRevealed', replayed: false }))
    expect(result.current.takeover).toBeNull()
    act(() => result.current.endMoment())
    expect(result.current.takeover).toBe('hint')
  })

  it('drops a held hint when someone changes the view by hand', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
    act(() => result.current.react({ type: 'stage.hintRevealed', replayed: false }))
    act(() => result.current.select('evidences'))
    act(() => result.current.endMoment())
    expect(result.current.takeover).toBeNull()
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
    act(() => void vi.advanceTimersByTime(10_000))
    expect(result.current.moment?.kind).toBe('unlock')
    expect(run).not.toHaveBeenCalled()
    act(() => result.current.endMoment())
    expect(run).toHaveBeenCalledOnce()
    act(() => result.current.whenCalm(run))
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('lets a moment replace a hint sheet, and a manual view change end the moment', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.hintRevealed', replayed: false }))
    expect(result.current.takeover).toBe('hint')
    act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
    expect(result.current.takeover).toBeNull()
    expect(result.current.moment?.kind).toBe('solution')
    act(() => result.current.select('board'))
    expect(result.current.moment).toBeNull()
  })

  it('does not drag the room back if someone chose a view meanwhile', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    act(() => result.current.select('evidences'))
    act(() => void vi.advanceTimersByTime(TAKEOVER_MS))
    expect(result.current.view).toBe('evidences')
  })

  it('ignores replayed events', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.hintRevealed', replayed: true }))
    act(() => void vi.advanceTimersByTime(20_000))
    expect(result.current.takeover).toBeNull()
  })

  it('holds an event back while someone is using the controller, then still shows it', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.touch())
    act(() => void vi.advanceTimersByTime(4000))
    act(() => result.current.react({ type: 'stage.hintRevealed', replayed: false }))
    expect(result.current.takeover).toBeNull()
    act(() => void vi.advanceTimersByTime(5999))
    expect(result.current.takeover).toBeNull()
    act(() => void vi.advanceTimersByTime(1))
    expect(result.current.takeover).toBe('hint')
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
      act(() => void vi.advanceTimersByTime(TAKEOVER_MS * 3))
      expect(result.current.view).toBe('accusation')
      expect(result.current.takeover).toBeNull()
    })

    it('clears a hint takeover that is up when the accusation lands', () => {
      const { result } = renderHook(() => useDisplayView('accusation'))
      act(() => result.current.react({ type: 'stage.hintRevealed', replayed: false }))
      expect(result.current.takeover).toBe('hint')
      act(() => result.current.react({ type: 'accusation.succeeded', replayed: false }))
      expect(result.current.takeover).toBeNull()
    })

    it('cancels a peek or takeover that was queued behind the controller grace', () => {
      const { result } = renderHook(() => useDisplayView('accusation'))
      act(() => result.current.touch())
      act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
      act(() => result.current.react({ type: 'stage.hintRevealed', replayed: false }))
      act(() => result.current.react({ type: 'accusation.started', replayed: false }))
      act(() => void vi.advanceTimersByTime(30_000))
      expect(result.current.view).toBe('accusation')
      expect(result.current.takeover).toBeNull()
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
