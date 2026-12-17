import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import type { CurrentStage } from '../api/client'
import { arrival } from './arrival'
import { ARRIVAL_READY_MS, ArrivalMoment } from './ArrivalMoment'
import { sound } from './sound'

const stage = {
  id: 's2',
  number: 2,
  title: 'El andén vacío',
  totalStages: 3,
  isLastStage: false,
  challenge: { type: 'question', text: '¿Quién validó el billete?' },
  hints: [],
} as unknown as CurrentStage

/** The stage band the values fly into (jsdom lays nothing out, so every box is measured the same). */
function band() {
  document.body.insertAdjacentHTML(
    'beforeend',
    `<header id="band"><p class="band__chip band__chip--stage">Etapa 2 de 3</p><h1 class="band__title">El andén vacío</h1>
     <p class="band__badge"><span>3 de servicio</span></p></header>`,
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 100, height: 20, right: 110, bottom: 40, x: 10, y: 20, toJSON: () => ({}) })
}

function motion(reduced: boolean) {
  const original = window.matchMedia
  window.matchMedia = ((q: string) => ({ ...original(q), matches: /reduced-motion/.test(q) ? reduced : original(q).matches })) as typeof window.matchMedia
  return () => (window.matchMedia = original)
}

const shown = (id: string) => document.querySelector<HTMLElement>(`[data-line="${id}"]`)?.style.display === 'grid'

describe('ArrivalMoment', () => {
  let restore: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    sound.reset()
    restore = motion(false)
  })
  afterEach(() => {
    restore()
    document.getElementById('band')?.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('waits for the sound question, prints the message, tears it off and flies its values into the band', async () => {
    band()
    const play = vi.spyOn(sound, 'play')
    const onDone = vi.fn()
    const { rerender } = render(<ArrivalMoment held ready stage={stage} detectives={3} onDone={onDone} />)
    // Everything is on the paper already, but nothing is printed while the question is up.
    expect(screen.getByText('El andén vacío', { selector: '.teletype__value' })).toBeInTheDocument()
    expect(screen.getByText('2 de 3')).toBeInTheDocument()
    expect(screen.getByText('3 de servicio', { selector: '.teletype__value' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(shown('head')).toBe(false)
    expect(play).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    rerender(<ArrivalMoment held={false} ready stage={stage} detectives={3} onDone={onDone} />)
    expect(screen.getByRole('status')).toHaveTextContent('Tablero conectado.')
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(shown('head')).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    for (const id of ['head', 'route', 'rule', 'stage', 'title', 'patrol', 'time', 'status', 'end']) expect(shown(id)).toBe(true)
    expect(document.querySelector('.teletype__sheet')).toHaveAttribute('data-torn')
    const cues = play.mock.calls.map((c) => c[0])
    expect(cues).toContain('teletype')
    expect(cues).toContain('tear')
    expect(cues).toContain('paper')
    // The flyers are gone once they land.
    expect(document.querySelector('.teletype__flyer')).toBeNull()
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('leaves out the lines whose data never comes, and still opens the wall', async () => {
    const onDone = vi.fn()
    render(<ArrivalMoment held={false} ready={false} onDone={onDone} />)
    // The printer idles while the wall is read, but not for ever.
    await act(() => vi.advanceTimersByTimeAsync(ARRIVAL_READY_MS - 100))
    expect(shown('head')).toBe(false)
    await act(() => vi.advanceTimersByTimeAsync(12_000))
    expect(document.querySelector('[data-line="stage"]')).toBeNull()
    expect(document.querySelector('[data-line="patrol"]')).toBeNull()
    expect(shown('end')).toBe(true)
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('feeds the finished sheet up a line at a time, in one animation', async () => {
    const heights: Record<string, number> = { head: 20, route: 40, rule: 60, stage: 80, title: 100, patrol: 120, time: 140, status: 160, end: 180 }
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return (heights[this.dataset.line ?? ''] ?? 0) - 20
    })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.dataset.line) return 20
      return this.querySelector('[data-line="end"]') && shown('end') ? 200 : 10
    })
    const runs: { el: Element; frames: Keyframe[] }[] = []
    const animate = vi.fn(function (this: Element, frames: Keyframe[]) {
      runs.push({ el: this, frames })
      return { finished: Promise.resolve(), cancel: vi.fn() } as unknown as Animation
    })
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate })
    try {
      render(<ArrivalMoment held={false} ready stage={stage} detectives={3} onDone={vi.fn()} />)
      await act(() => vi.advanceTimersByTimeAsync(1000))
      const feed = runs[0]
      expect(feed.el).toHaveClass('teletype__sheet')
      const ys = feed.frames.map((f) => Number(/-?[\d.]+/.exec(String(f.transform))![0]))
      expect(ys[0]).toBe(190)
      expect(ys.at(-1)).toBe(0)
      expect([...ys].sort((a, b) => b - a)).toEqual(ys)
      expect(new Set(ys).size).toBe(10)
      const offsets = feed.frames.map((f) => f.offset as number)
      expect([...offsets].sort((a, b) => a - b)).toEqual(offsets)
      expect([offsets[0], offsets.at(-1)]).toEqual([0, 1])
      // No line is animated on its own.
      expect(runs.some((r) => (r.el as HTMLElement).dataset.line)).toBe(false)
    } finally {
      Reflect.deleteProperty(Element.prototype, 'animate')
    }
  })

  it('plays to the end whatever is pressed', async () => {
    const onDone = vi.fn()
    render(<ArrivalMoment held={false} ready stage={stage} detectives={3} onDone={onDone} />)
    for (const key of ['Enter', 'ArrowRight', '2', 'Escape']) {
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key })))
      act(() => void window.dispatchEvent(new MouseEvent('click')))
      await act(() => vi.advanceTimersByTimeAsync(200))
    }
    expect(onDone).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(8000))
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('leaves input alone while the sound question is up, and takes it once answered', () => {
    const heard = vi.fn()
    document.body.addEventListener('keydown', heard)
    const press = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }))
    const { rerender } = render(<ArrivalMoment held ready stage={stage} detectives={3} onDone={vi.fn()} />)
    press()
    expect(heard).toHaveBeenCalledOnce()
    rerender(<ArrivalMoment held={false} ready stage={stage} detectives={3} onDone={vi.fn()} />)
    press()
    expect(heard).toHaveBeenCalledOnce()
    document.body.removeEventListener('keydown', heard)
  })

  it('under reduced motion shows the whole printed sheet, silently, then fades to the wall', async () => {
    restore()
    restore = motion(true)
    const play = vi.spyOn(sound, 'play')
    const onDone = vi.fn()
    render(<ArrivalMoment held={false} ready stage={stage} detectives={3} onDone={onDone} />)
    await act(() => vi.advanceTimersByTimeAsync(200))
    for (const id of ['head', 'stage', 'title', 'patrol', 'end']) expect(shown(id)).toBe(true)
    expect(document.querySelector('.teletype__sheet')).toHaveAttribute('data-torn')
    expect(onDone).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(onDone).toHaveBeenCalledOnce()
    expect(play).not.toHaveBeenCalled()
  })
})

describe('arrival', () => {
  it('is a one-shot flag that reading does not consume', () => {
    arrival.clear()
    expect(arrival.peek()).toBe(false)
    arrival.mark()
    expect(arrival.peek()).toBe(true)
    expect(arrival.peek()).toBe(true)
    arrival.clear()
    expect(arrival.peek()).toBe(false)
  })
})
