import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { FinaleBoard } from './FinaleBoard'
import { FinaleMoment } from './FinaleMoment'
import { sound } from './sound'

const culprit = { id: 'c3', name: 'Aurelio', imageUrl: 'a.png' }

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
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each([
    ['solved', 'Caso resuelto. Fue Aurelio.', []],
    ['exhausted', 'Caso sin resolver. Fue Aurelio.', ['sting']],
  ] as const)('%s: names the culprit, then lights the cell when the door slams', async (kind, announced, verdict) => {
    const at: Record<string, number> = {}
    const start = Date.now()
    const play = vi.spyOn(sound, 'play').mockImplementation((name) => void (at[name] = Date.now() - start))
    const onSwap = vi.fn()
    const onLit = vi.fn()
    const onDone = vi.fn()
    render(<FinaleMoment kind={kind} culprit={culprit} onSwap={onSwap} onLit={onLit} onDone={onDone} />)
    const step = () => document.querySelector<HTMLElement>('.finale-title')?.dataset.step
    const steps: [string | undefined, number][] = [[step(), 0]]
    expect(screen.getByRole('status')).toHaveTextContent(announced)
    expect(onSwap).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(onSwap).toHaveBeenCalledOnce()
    while (onDone.mock.calls.length === 0 && Date.now() - start < 15_000) {
      await act(() => vi.advanceTimersByTimeAsync(10))
      if (step() !== steps.at(-1)?.[0]) {
        steps.push([step(), Date.now() - start])
        // The board's words wait for the room, not for the lamp.
        expect(onLit).toHaveBeenCalledTimes(step() === 'room' ? 1 : 0)
      }
    }
    expect(steps.map(([name]) => name)).toEqual(['dark', 'it', 'name', 'dark', 'lamp', 'dip', 'lamp', 'room'])
    // The lamp comes on with the latch, 1.28 s into the recording.
    const lamp = steps.find(([name]) => name === 'lamp')?.[1] ?? 0
    expect(Math.abs(lamp - at.cellDoor - 1280)).toBeLessThanOrEqual(20)
    expect(onSwap).toHaveBeenCalledOnce()
    expect(onDone).toHaveBeenCalledOnce()
    expect(play.mock.calls.map((c) => c[0])).toEqual(['lift', ...Array<string>(6).fill('string'), 'stamp', ...verdict, 'cellDoor'])
  })

  it('stops without touching the wall when it is taken away', async () => {
    const onSwap = vi.fn()
    const onLit = vi.fn()
    const onDone = vi.fn()
    const { unmount } = render(<FinaleMoment kind="solved" culprit={culprit} onSwap={onSwap} onLit={onLit} onDone={onDone} />)
    unmount()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(onSwap).not.toHaveBeenCalled()
    expect(onLit).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it.each([
    ['solved', 'cellDoor'],
    ['exhausted', 'sting'],
  ] as const)('%s, under reduced motion: only sounds and goes straight to the end board', async (kind, cue) => {
    restore()
    restore = motion(true)
    const play = vi.spyOn(sound, 'play')
    const onSwap = vi.fn()
    const onLit = vi.fn()
    const onDone = vi.fn()
    render(<FinaleMoment kind={kind} culprit={culprit} onSwap={onSwap} onLit={onLit} onDone={onDone} />)
    await act(() => vi.advanceTimersByTimeAsync(50))
    expect(onSwap).toHaveBeenCalledOnce()
    expect(onDone).toHaveBeenCalledOnce()
    expect(onLit).not.toHaveBeenCalled()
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

  it.each([
    ['solved', /plate-brass/],
    ['exhausted', /plate-enamel/],
  ] as const)('%s: shuts the cell door over the print, with its own plate and the name on the card', (kind, plate) => {
    render(<FinaleBoard {...props} kind={kind} live={false} />)
    expect(screen.getByAltText('Culpable').getAttribute('src')).toMatch(plate)
    expect(document.querySelector('.cell .cell__name')).toHaveTextContent('Aurelio')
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
