import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import type { CurrentStage } from '../api/client'
import { arrival } from './arrival'
import { ArrivalMoment } from './ArrivalMoment'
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
    const { rerender } = render(<ArrivalMoment held stage={stage} detectives={3} onDone={onDone} />)
    // Everything is on the paper already, but nothing is printed while the question is up.
    expect(screen.getByText('El andén vacío', { selector: '.teletype__value' })).toBeInTheDocument()
    expect(screen.getByText('2 de 3')).toBeInTheDocument()
    expect(screen.getByText('3 de servicio', { selector: '.teletype__value' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(shown('head')).toBe(false)
    expect(play).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    rerender(<ArrivalMoment held={false} stage={stage} detectives={3} onDone={onDone} />)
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
    render(<ArrivalMoment held={false} onDone={onDone} />)
    await act(() => vi.advanceTimersByTimeAsync(15_000))
    expect(document.querySelector('[data-line="stage"]')).toBeNull()
    expect(document.querySelector('[data-line="patrol"]')).toBeNull()
    expect(shown('end')).toBe(true)
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('plays to the end whatever is pressed', async () => {
    const onDone = vi.fn()
    render(<ArrivalMoment held={false} stage={stage} detectives={3} onDone={onDone} />)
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
    const { rerender } = render(<ArrivalMoment held stage={stage} detectives={3} onDone={vi.fn()} />)
    press()
    expect(heard).toHaveBeenCalledOnce()
    rerender(<ArrivalMoment held={false} stage={stage} detectives={3} onDone={vi.fn()} />)
    press()
    expect(heard).toHaveBeenCalledOnce()
    document.body.removeEventListener('keydown', heard)
  })

  it('under reduced motion shows the whole printed sheet, silently, then fades to the wall', async () => {
    restore()
    restore = motion(true)
    const play = vi.spyOn(sound, 'play')
    const onDone = vi.fn()
    render(<ArrivalMoment held={false} stage={stage} detectives={3} onDone={onDone} />)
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
