import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { FinaleBoard } from './FinaleBoard'
import { FinaleMoment } from './FinaleMoment'
import { sound } from './sound'

const culprit = { id: 'c3', name: 'Aurelio', imageUrl: 'a.png' }

/** A grid cell and an end-board print the moment can measure (jsdom lays nothing out). */
function wall() {
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div id="wall"><ul class="acc-grid"><li data-character-id="c1"></li><li data-character-id="c3"></li></ul>
     <div class="acc__tape"></div><div class="acc__tape"></div><div class="fboard"><figure class="finale-print"></figure></div></div>`,
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 100, height: 121, right: 110, bottom: 141, x: 10, y: 20, toJSON: () => ({}) })
}

function motion(reduced: boolean) {
  const original = window.matchMedia
  window.matchMedia = ((q: string) => ({ ...original(q), matches: /reduced-motion/.test(q) ? reduced : original(q).matches })) as typeof window.matchMedia
  return () => (window.matchMedia = original)
}

describe('FinaleMoment', () => {
  let restore: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    sound.reset()
    restore = motion(false)
  })
  afterEach(() => {
    restore()
    document.getElementById('wall')?.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('solved: cuts to black, builds the end board behind it, then names the culprit to the same sounds', async () => {
    const play = vi.spyOn(sound, 'play')
    const onSwap = vi.fn()
    const onDone = vi.fn()
    render(<FinaleMoment kind="solved" culprit={culprit} onSwap={onSwap} onDone={onDone} />)
    const step = () => document.querySelector<HTMLElement>('.finale-title')?.dataset.step
    expect(screen.getByRole('status')).toHaveTextContent('Caso resuelto. Fue Aurelio.')
    expect(step()).toBe('dark')
    expect(onSwap).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(onSwap).toHaveBeenCalledOnce()
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(step()).toBe('it')
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(step()).toBe('name')
    expect(onDone).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(onSwap).toHaveBeenCalledOnce()
    expect(onDone).toHaveBeenCalledOnce()
    expect(play.mock.calls.map((c) => c[0])).toEqual(['lift', ...Array<string>(6).fill('string'), 'stamp', 'solved', 'tapePeel', 'lift'])
  })

  it('solved: stops without touching the wall when it is taken away', async () => {
    const onSwap = vi.fn()
    const onDone = vi.fn()
    const { unmount } = render(<FinaleMoment kind="solved" culprit={culprit} onSwap={onSwap} onDone={onDone} />)
    unmount()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(onSwap).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('unsolved: lifts the print off the grid, stamps it and flies it onto the end board', async () => {
    wall()
    const play = vi.spyOn(sound, 'play')
    const onSwap = vi.fn()
    const onDone = vi.fn()
    render(<FinaleMoment kind="exhausted" culprit={culprit} onSwap={onSwap} onDone={onDone} />)
    expect(screen.getByRole('status')).toHaveTextContent('Caso sin resolver. Fue Aurelio.')
    expect(document.querySelector<HTMLElement>('[data-character-id="c3"]')?.style.visibility).toBe('hidden')
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(onSwap).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(onSwap).toHaveBeenCalledOnce()
    expect(onDone).toHaveBeenCalledOnce()
    for (const cue of ['lampOut', 'spotlight', 'sting', 'stamp', 'lift']) expect(play.mock.calls.map((c) => c[0])).toContain(cue)
  })

  it.each([
    ['solved', 'solved'],
    ['exhausted', 'sting'],
  ] as const)('%s, under reduced motion: only sounds and goes straight to the end board', async (kind, cue) => {
    restore()
    restore = motion(true)
    wall()
    const play = vi.spyOn(sound, 'play')
    const onSwap = vi.fn()
    const onDone = vi.fn()
    render(<FinaleMoment kind={kind} culprit={culprit} onSwap={onSwap} onDone={onDone} />)
    await act(() => vi.advanceTimersByTimeAsync(50))
    expect(onSwap).toHaveBeenCalledOnce()
    expect(onDone).toHaveBeenCalledOnce()
    expect(play).toHaveBeenCalledWith(cue)
  })
})

describe('FinaleBoard', () => {
  let restore: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    restore = motion(false)
  })
  afterEach(() => {
    restore()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
  const props = { kind: 'solved' as const, culprit, accused: [], loading: false, failed: false, onRetry: () => {}, arriving: false }

  it('seen live, types the report out a paragraph at a time with key clicks, then keeps it', async () => {
    const play = vi.spyOn(sound, 'play')
    render(<FinaleBoard {...props} live walkthrough={'Uno dos tres.\nCuatro.'} />)
    // Screen readers get the whole text while it is typed.
    expect(document.querySelector('.sr-only')).toHaveTextContent('Uno dos tres.Cuatro.')
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(document.querySelector('.is-typing')?.textContent).toMatch(/^Uno/)
    expect(play).toHaveBeenCalledWith('key')
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect([...document.querySelectorAll('.report__body p')].map((p) => p.textContent)).toEqual(['Uno dos tres.', 'Cuatro.'])
    expect(document.querySelector('.is-typing')).not.toBeInTheDocument()
    expect(document.querySelector('.sr-only')).not.toBeInTheDocument()
  })

  it('stamps the print only when a solved end was seen live, once it is on the board', () => {
    const stamping = () => document.querySelector('.fboard')?.classList.contains('is-stamping')
    const { rerender } = render(<FinaleBoard {...props} arriving live />)
    expect(stamping()).toBe(false)
    rerender(<FinaleBoard {...props} live />)
    expect(stamping()).toBe(true)
    rerender(<FinaleBoard {...props} live={false} />)
    expect(stamping()).toBe(false)
    rerender(<FinaleBoard {...props} kind="exhausted" live />)
    expect(stamping()).toBe(false)
  })

  it('stands the print alone when there is no story to tell, and says how many tries it took', () => {
    render(<FinaleBoard {...props} accused={['Elvira', 'Ramón']} live={false} />)
    expect(document.querySelector('.fboard')).toHaveClass('is-solo')
    expect(screen.getByText('Acertasteis al tercer intento')).toBeInTheDocument()
    expect(screen.getByText('Antes: Elvira · Ramón')).toBeInTheDocument()
  })

  it('says the story is on its way while it is read, and keeps the report empty while the print lands', () => {
    const { rerender } = render(<FinaleBoard {...props} loading live={false} />)
    expect(screen.getByRole('status')).toHaveTextContent('Leyendo la confesión…')
    rerender(<FinaleBoard {...props} arriving live walkthrough="Uno." />)
    expect(document.querySelector('.fboard')).toHaveClass('is-arriving')
    expect(screen.queryByText('Uno.')).not.toBeInTheDocument()
  })
})
