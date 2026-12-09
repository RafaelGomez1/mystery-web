import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { CurrentStage } from '../api/client'
import { MOMENT_MS } from './displayModel'
import { sound } from './sound'
import { MOMENT_READY_MS, TapeMoment } from './TapeMoment'

const stage = (over: Partial<CurrentStage> = {}): CurrentStage => ({
  id: 's3',
  number: 3,
  title: 'The Accusation',
  totalStages: 3,
  isLastStage: true,
  challenge: { type: 'question', text: '¿Desde qué teléfono se hizo la llamada?' },
  hints: [],
  ...over,
})

const run = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

const original = window.matchMedia
function reducedMotion(on: boolean) {
  window.matchMedia = ((query: string) => ({ ...original(query), matches: on && query.includes('reduced-motion') })) as typeof window.matchMedia
}

describe('TapeMoment', () => {
  let play: MockInstance<typeof sound.play>
  beforeEach(() => {
    vi.useFakeTimers()
    reducedMotion(false)
    play = vi.spyOn(sound, 'play').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.useRealTimers()
    play.mockRestore()
    window.matchMedia = original
  })

  describe('unlock', () => {
    it('waits for the next stage, then tears the tape open on it and finishes', async () => {
      const onDone = vi.fn()
      const { rerender } = render(<TapeMoment kind="unlock" stage={stage({ id: 's2' })} fromStageId="s2" attemptsLeft={3} onDone={onDone} />)
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      rerender(<TapeMoment kind="unlock" stage={stage()} fromStageId="s2" attemptsLeft={3} onDone={onDone} />)
      expect(screen.getByRole('status')).toHaveTextContent('Etapa 3 de 3 desbloqueada: The Accusation')
      expect(screen.getByText('03')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'The Accusation' })).toBeInTheDocument()
      expect(screen.getByText('de 3 · nuevas evidencias')).toBeInTheDocument()
      await run(1)
      expect(play).toHaveBeenCalledWith('tapeStretch')
      await run(900)
      expect(play).toHaveBeenCalledWith('tapeRip')
      expect(onDone).not.toHaveBeenCalled()
      await run(MOMENT_MS.unlock)
      expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('is skipped and logged when the new stage is never read', async () => {
      const onDone = vi.fn()
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      render(<TapeMoment kind="unlock" stage={stage()} fromStageId="s3" attemptsLeft={3} onDone={onDone} />)
      await run(MOMENT_READY_MS)
      expect(onDone).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalled()
      warn.mockRestore()
    })

    it('under reduced motion shows the torn tape and fades the stage in, with no tape sound', async () => {
      reducedMotion(true)
      const onDone = vi.fn()
      const { container } = render(<TapeMoment kind="unlock" stage={stage()} fromStageId="s2" attemptsLeft={3} onDone={onDone} />)
      expect(container.querySelector<HTMLElement>('.moment__half--left')?.style.transform).toContain('rotate(9deg)')
      expect(play).not.toHaveBeenCalled()
      await run(MOMENT_MS.unlock)
      expect(onDone).toHaveBeenCalledTimes(1)
    })
  })

  describe('solution', () => {
    const walkthrough = 'La llamada entró a las 3:12.\nEl revisor no vio a nadie.'

    it('shows the solution, the question and the walkthrough, peels both strips and stays 30 seconds', async () => {
      const onDone = vi.fn()
      render(<TapeMoment kind="solution" stage={stage({ number: 2, solution: 'Desde la cabina de la estación', walkthrough })} attemptsLeft={3} onDone={onDone} />)
      expect(screen.getByText('Solución · Etapa 2 de 3')).toBeInTheDocument()
      expect(screen.getByText('¿Desde qué teléfono se hizo la llamada?')).toBeInTheDocument()
      expect(screen.getByRole('article', { name: 'Desde la cabina de la estación' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Cómo se llega' })).toBeInTheDocument()
      expect(screen.getByText('El revisor no vio a nadie.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cerrar · OK' })).toHaveFocus()
      await run(1)
      expect(play).toHaveBeenCalledWith('tapeSlap')
      await run(2500)
      expect(play).toHaveBeenCalledWith('tapePeel', expect.any(Number))
      await run(MOMENT_MS.solution - 1000)
      expect(onDone).not.toHaveBeenCalled()
      await run(1000)
      expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('splits a long walkthrough into two columns and steps its size down', () => {
      const long = Array.from({ length: 6 }, (_, i) => `Párrafo ${i} ${'x'.repeat(130)}`).join('\n')
      const { container } = render(<TapeMoment kind="solution" stage={stage({ solution: 'S', walkthrough: long })} attemptsLeft={3} onDone={() => undefined} />)
      const walk = container.querySelector('.moment__walk')
      expect(walk).toHaveAttribute('data-cols', '2')
      expect(walk).toHaveAttribute('data-size', 'sm')
    })

    it('shows the solution alone when there is no walkthrough or question', () => {
      render(<TapeMoment kind="solution" stage={stage({ solution: 'Fue el mayordomo', challenge: { type: 'culpritSelection' } as never })} attemptsLeft={3} onDone={() => undefined} />)
      expect(screen.getByText('Fue el mayordomo')).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Cómo se llega' })).not.toBeInTheDocument()
      expect(screen.queryByText('¿Desde qué teléfono se hizo la llamada?')).not.toBeInTheDocument()
    })

    it('closes on the button, Escape and Backspace but not on other keys, and gives focus back', async () => {
      const outside = document.createElement('button')
      document.body.appendChild(outside)
      outside.focus()
      const onDone = vi.fn()
      const { unmount } = render(<TapeMoment kind="solution" stage={stage({ solution: 'S' })} attemptsLeft={3} onDone={onDone} />)
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' })))
      expect(onDone).not.toHaveBeenCalled()
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' })))
      act(() => screen.getByRole('button', { name: 'Cerrar · OK' }).click())
      expect(onDone).toHaveBeenCalledTimes(3)
      unmount()
      expect(outside).toHaveFocus()
      outside.remove()
    })

    it('is skipped when the solution never arrives', async () => {
      const onDone = vi.fn()
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      render(<TapeMoment kind="solution" stage={stage()} attemptsLeft={3} onDone={onDone} />)
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      await run(MOMENT_READY_MS)
      expect(onDone).toHaveBeenCalledTimes(1)
      warn.mockRestore()
    })

    it('under reduced motion drops the strips and shows everything at once', async () => {
      reducedMotion(true)
      const onDone = vi.fn()
      const { container } = render(<TapeMoment kind="solution" stage={stage({ solution: 'S', walkthrough })} attemptsLeft={3} onDone={onDone} />)
      expect(container.querySelector<HTMLElement>('.moment__seal')?.style.display).toBe('none')
      expect(container.querySelector<HTMLElement>('.moment__answer')?.style.opacity).toBe('1')
      await run(MOMENT_MS.solution + 1000)
      expect(onDone).toHaveBeenCalledTimes(1)
    })
  })

  describe('accusation', () => {
    it('slaps six strips across, lands the wide one with the attempts left, and finishes', async () => {
      const onDone = vi.fn()
      const { container } = render(<TapeMoment kind="accusation" attemptsLeft={3} onDone={onDone} />)
      expect(container.querySelectorAll('.moment__strip')).toHaveLength(6)
      expect(screen.getByText('¿Quién fue?')).toBeInTheDocument()
      expect(screen.getByText('Empieza la acusación · 3 intentos')).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('Quedan 3 intentos.')
      await run(1200)
      expect(play.mock.calls.filter(([cue]) => cue === 'tapeSlap')).toHaveLength(6)
      expect(play).toHaveBeenCalledWith('tapeThud')
      await run(MOMENT_MS.accusation)
      expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('says one attempt in the singular, and under reduced motion shows the tape still', async () => {
      reducedMotion(true)
      const onDone = vi.fn()
      const { container } = render(<TapeMoment kind="accusation" attemptsLeft={1} onDone={onDone} />)
      expect(screen.getByText('Empieza la acusación · 1 intento')).toBeInTheDocument()
      expect(container.querySelector<HTMLElement>('.moment__hero')?.style.opacity).toBe('1')
      expect(play).not.toHaveBeenCalled()
      await run(MOMENT_MS.accusation)
      expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('a cancelled run leaves the strips to the run that replaced it', async () => {
      const { container, unmount } = render(<TapeMoment kind="solution" stage={stage({ solution: 'S' })} attemptsLeft={3} onDone={() => undefined} />)
      const seal = container.querySelector<HTMLElement>('.moment__seal')
      unmount()
      await run(3000)
      expect(seal?.style.visibility).toBe('')
    })

    it('stops when it is taken off the wall early', async () => {
      const onDone = vi.fn()
      const { unmount } = render(<TapeMoment kind="accusation" attemptsLeft={3} onDone={onDone} />)
      await run(200)
      unmount()
      await run(MOMENT_MS.accusation)
      expect(onDone).not.toHaveBeenCalled()
    })
  })
})
