import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBackGuard } from './useBackGuard'

const state = () => window.history.state as { guard?: boolean; idx?: number } | null

describe('useBackGuard', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState(null, '')
  })

  it('adds the spare entry on the first press, keeping what was there, and only once', () => {
    window.history.replaceState({ idx: 2 }, '')
    const push = vi.spyOn(window.history, 'pushState')
    renderHook(() => useBackGuard())
    expect(push).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 'ArrowDown' })
    fireEvent.pointerUp(document.body)
    expect(push).toHaveBeenCalledTimes(1)
    expect(state()).toEqual({ idx: 2, guard: true })
  })

  it('puts the entry back when the browser goes back, and hands the page the Back', () => {
    const seen = vi.fn()
    window.addEventListener('keydown', seen)
    renderHook(() => useBackGuard())
    fireEvent.popState(window)
    expect(state()?.guard).toBe(true)
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ key: 'GoBack' }))
    window.removeEventListener('keydown', seen)
  })

  it('does not count twice a Back the page already got as a key', () => {
    const seen = vi.fn()
    renderHook(() => useBackGuard())
    fireEvent.keyDown(document.body, { key: 'GoBack' })
    window.addEventListener('keydown', seen)
    fireEvent.popState(window)
    expect(seen).not.toHaveBeenCalled()
    window.removeEventListener('keydown', seen)
  })
})
