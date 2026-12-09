import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PolaroidName, Tack } from './Polaroid'

/** jsdom has no layout: fake a strip of the given size whose text is about 0.4em wide per letter. */
function fakeStrip(width: number, height: number) {
  const px = (el: HTMLElement) => parseFloat(el.style.fontSize) || 16
  const lines = (el: HTMLElement) => (el.classList.contains('is-two') ? 2 : 1)
  const textWidth = (el: HTMLElement) => {
    const words = (el.textContent ?? '').split(' ')
    const full = (el.textContent ?? '').length * px(el) * 0.4
    // Two lines: the longest half (by words) has to fit.
    if (lines(el) === 1) return full
    const mid = Math.ceil(words.length / 2)
    return Math.max(words.slice(0, mid).join(' ').length, words.slice(mid).join(' ').length) * px(el) * 0.4
  }
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return Math.max(width, textWidth(this))
  })
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return Math.max(height, lines(this) * px(this) * 0.95)
  })
}

afterEach(() => vi.restoreAllMocks())

describe('PolaroidName', () => {
  it('keeps a short name on one line, as large as the strip allows', () => {
    fakeStrip(200, 50)
    render(<PolaroidName className="polaroid__name" name="Bob" />)
    const el = screen.getByText('Bob')
    expect(el.className).toBe('polaroid__name')
    expect(el.style.fontSize).toBe('31px')
  })

  it('shrinks a longer name until it fits one line', () => {
    fakeStrip(150, 50)
    render(<PolaroidName className="polaroid__name" name="Mercedes Ortiz" />)
    const el = screen.getByText('Mercedes Ortiz')
    expect(el.classList.contains('is-two')).toBe(false)
    expect(parseFloat(el.style.fontSize)).toBeLessThan(31)
    expect(14 * parseFloat(el.style.fontSize) * 0.4).toBeLessThanOrEqual(151)
  })

  it('goes to two lines when one line would need too small a size', () => {
    fakeStrip(120, 50)
    render(<PolaroidName className="polaroid__name" name="Dr. Bartholomew Whitlock III" />)
    const el = screen.getByText('Dr. Bartholomew Whitlock III')
    expect(el.classList.contains('is-two')).toBe(true)
    expect(el.classList.contains('is-clamped')).toBe(false)
    expect(parseFloat(el.style.fontSize)).toBeGreaterThanOrEqual(12)
  })

  it('clamps to two lines with an ellipsis when even 12px does not fit', () => {
    fakeStrip(40, 14)
    render(<PolaroidName className="polaroid__name" name="Bartholomew Whitlock Montgomery" />)
    const el = screen.getByText('Bartholomew Whitlock Montgomery')
    expect(el.classList.contains('is-clamped')).toBe(true)
    expect(el.style.fontSize).toBe('12px')
  })

  it('can be hidden from assistive tech when the card carries the name', () => {
    render(<PolaroidName className="polaroid__name" name="Iris Kemp" hidden />)
    expect(screen.getByText('Iris Kemp').getAttribute('aria-hidden')).toBe('true')
  })
})

describe('Tack', () => {
  it('is decorative and its gradients have ids of their own', () => {
    const { container } = render(
      <>
        <Tack />
        <Tack />
      </>,
    )
    const svgs = container.querySelectorAll('svg.tack')
    expect(svgs).toHaveLength(2)
    expect(svgs[0].getAttribute('aria-hidden')).toBe('true')
    const ids = [...container.querySelectorAll('[id]')].map((n) => n.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
