import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMediaQuery } from './useMediaQuery'
import { useWallRoot } from './useWallRoot'

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.classList.remove('is-wall')
})

describe('useMediaQuery', () => {
  function stubMedia(initial: boolean) {
    let matches = initial
    const listeners = new Set<() => void>()
    const removed = vi.fn()
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return matches
      },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => {
        listeners.delete(fn)
        removed()
      },
    }))
    return {
      set(v: boolean) {
        matches = v
        listeners.forEach((l) => l())
      },
      removed,
    }
  }

  it('reflects the query and follows changes', () => {
    const media = stubMedia(false)
    const { result } = renderHook(() => useMediaQuery('(min-width: 1000px)'))
    expect(result.current).toBe(false)
    act(() => media.set(true))
    expect(result.current).toBe(true)
  })

  it('stops listening on unmount', () => {
    const media = stubMedia(true)
    const { unmount } = renderHook(() => useMediaQuery('(min-width: 1000px)'))
    unmount()
    expect(media.removed).toHaveBeenCalled()
  })
})

describe('useWallRoot', () => {
  it('forces the dark theme and wall class, then restores a previous theme', () => {
    const root = document.documentElement
    root.setAttribute('data-theme', 'light')
    const { unmount } = renderHook(() => useWallRoot())
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(root).toHaveClass('is-wall')
    unmount()
    expect(root).toHaveAttribute('data-theme', 'light')
    expect(root).not.toHaveClass('is-wall')
  })

  it('removes the theme attribute again when there was none', () => {
    const root = document.documentElement
    const { unmount } = renderHook(() => useWallRoot())
    expect(root).toHaveAttribute('data-theme', 'dark')
    unmount()
    expect(root).not.toHaveAttribute('data-theme')
  })
})

describe('useMediaQuery on the server', () => {
  it('renders as not matching, since there is no window to ask', async () => {
    const { renderToString } = await import('react-dom/server')
    function Probe() {
      return <span>{useMediaQuery('(min-width: 1px)') ? 'yes' : 'no'}</span>
    }
    expect(renderToString(<Probe />)).toContain('no')
  })
})
