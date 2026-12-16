import { act, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { DetectiveArrival } from './DetectiveArrival'

function motion(reduced: boolean) {
  const original = window.matchMedia
  window.matchMedia = ((q: string) => ({ ...original(q), matches: /reduced-motion/.test(q) ? reduced : original(q).matches })) as typeof window.matchMedia
  return () => (window.matchMedia = original)
}

const shown = (id: string) => document.querySelector<HTMLElement>(`[data-line="${id}"]`)?.style.display === 'grid'

/** The welcome card underneath, with the slot the codename lands in (jsdom lays nothing out, so every box is the same). */
function welcome() {
  const card = document.createElement('section')
  const slot = document.createElement('span')
  slot.textContent = 'Lince Astuto'
  card.append(slot)
  document.body.append(card)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 100, height: 20, right: 110, bottom: 40, x: 10, y: 20, toJSON: () => ({}) })
  const target = createRef<HTMLElement>()
  const reveal = createRef<HTMLElement>()
  target.current = slot
  reveal.current = card
  return { target, reveal, card }
}

describe('DetectiveArrival', () => {
  let restore: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    restore = motion(false)
  })
  afterEach(() => {
    restore()
    document.body.innerHTML = ''
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('prints the posting order, keys the codename out last, tears it off and flies the name into the welcome', async () => {
    const { target, reveal } = welcome()
    const onDone = vi.fn()
    render(<DetectiveArrival name="Lince Astuto" target={target} reveal={reveal} onDone={onDone} />)
    expect(screen.getByRole('status')).toHaveTextContent('Alta aceptada. Tu nombre en clave: Lince Astuto.')
    expect(screen.getByText('Lince Astuto', { selector: '.teletype__value' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(800))
    expect(shown('head')).toBe(true)
    expect(shown('name')).toBe(false)
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    for (const id of ['head', 'route', 'rule', 'status', 'time', 'orders', 'name', 'end']) expect(shown(id)).toBe(true)
    expect(document.querySelector('.teletype__sheet')).toHaveAttribute('data-torn')
    expect(document.querySelector('.teletype__flyer')).toBeNull()
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('a nameless member gets the order without a name line', async () => {
    const { target, reveal } = welcome()
    const onDone = vi.fn()
    render(<DetectiveArrival target={target} reveal={reveal} onDone={onDone} />)
    expect(screen.getByRole('status')).toHaveTextContent('Alta aceptada.')
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(document.querySelector('[data-line="name"]')).toBeNull()
    expect(shown('end')).toBe(true)
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('plays to the end whatever is pressed, and the page underneath never hears it', async () => {
    const { target, reveal, card } = welcome()
    const heard = vi.fn()
    const types = ['keydown', 'pointerdown', 'click']
    for (const type of types) card.addEventListener(type, heard)
    const press = () => {
      card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      card.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }))
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    }
    const onDone = vi.fn()
    const { unmount } = render(<DetectiveArrival name="Lince Astuto" target={target} reveal={reveal} onDone={onDone} />)
    for (let i = 0; i < 10; i++) {
      act(press)
      await act(() => vi.advanceTimersByTimeAsync(200))
    }
    expect(onDone).not.toHaveBeenCalled()
    expect(heard).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(8000))
    expect(onDone).toHaveBeenCalledOnce()
    // Once it is gone the page takes input again.
    unmount()
    press()
    expect(heard).toHaveBeenCalledTimes(types.length)
  })

  it('leaves the browser its own shortcuts', () => {
    const { target, reveal } = welcome()
    render(<DetectiveArrival name="Lince Astuto" target={target} reveal={reveal} onDone={vi.fn()} />)
    // `dispatchEvent` is false when the key was taken from the browser.
    const free = (init: KeyboardEventInit) => document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
    expect(free({ key: 'r', metaKey: true })).toBe(true)
    expect(free({ key: 'F5' })).toBe(true)
    expect(free({ key: 'Tab' })).toBe(false)
  })

  it('under reduced motion shows the whole printed sheet, then fades to the welcome', async () => {
    restore()
    restore = motion(true)
    const { target, reveal } = welcome()
    const onDone = vi.fn()
    render(<DetectiveArrival name="Lince Astuto" target={target} reveal={reveal} onDone={onDone} />)
    await act(() => vi.advanceTimersByTimeAsync(100))
    for (const id of ['head', 'status', 'name', 'end']) expect(shown(id)).toBe(true)
    expect(document.querySelector('.teletype__sheet')).toHaveAttribute('data-torn')
    expect(onDone).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(onDone).toHaveBeenCalledOnce()
  })
})
