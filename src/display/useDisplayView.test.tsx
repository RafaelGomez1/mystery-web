import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE_RETURN_MS, TAKEOVER_MS, type ViewId } from './displayModel'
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

  it('shows the evidences for 6 seconds on a new stage, then returns to the previous view', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.unlocked', replayed: false }))
    expect(result.current.view).toBe('evidences')
    act(() => void vi.advanceTimersByTime(TAKEOVER_MS))
    expect(result.current.view).toBe('board')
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

  it('shows the solution takeover and ignores unrelated events', () => {
    const { result } = renderHook(() => useDisplayView())
    act(() => result.current.react({ type: 'stage.solutionRevealed', replayed: false }))
    expect(result.current.takeover).toBe('solution')
    act(() => result.current.react({ type: 'member.joined', replayed: false }))
    expect(result.current.takeover).toBe('solution')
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
