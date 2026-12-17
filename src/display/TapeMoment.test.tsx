import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { CurrentStage } from '../api/client'
import { ANSWER_ONLY_MS, solutionPace } from './displayModel'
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

/** Comfortably past the end of the two short moments. */
const UNLOCK_MS = 2_900
const ACCUSATION_MS = 3_300
/** The sheet slapped up and both strips peeled, before the answer shows. */
const OPENING_MS = 2_200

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
      expect(screen.getByText('de 3 · nuevas pruebas')).toBeInTheDocument()
      await run(1)
      expect(play).toHaveBeenCalledWith('tapeStretch')
      await run(1250)
      expect(play).toHaveBeenCalledWith('tapeRip')
      expect(onDone).not.toHaveBeenCalled()
      await run(UNLOCK_MS)
      expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('lets the wall change behind the strip while it is held taut, once, and before it tears', async () => {
      const onReveal = vi.fn()
      render(<TapeMoment kind="unlock" stage={stage()} fromStageId="s2" attemptsLeft={3} onReveal={onReveal} onDone={() => undefined} />)
      await run(500)
      expect(onReveal).not.toHaveBeenCalled()
      await run(100)
      expect(onReveal).toHaveBeenCalledTimes(1)
      expect(play).not.toHaveBeenCalledWith('tapeRip')
      await run(UNLOCK_MS)
      expect(onReveal).toHaveBeenCalledTimes(1)
    })

    it('does not change the wall once it is taken off it', async () => {
      const onReveal = vi.fn()
      const { unmount } = render(<TapeMoment kind="unlock" stage={stage()} fromStageId="s2" attemptsLeft={3} onReveal={onReveal} onDone={() => undefined} />)
      await run(200)
      unmount()
      await run(UNLOCK_MS)
      expect(onReveal).not.toHaveBeenCalled()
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
      const onReveal = vi.fn()
      const { container } = render(<TapeMoment kind="unlock" stage={stage()} fromStageId="s2" attemptsLeft={3} onReveal={onReveal} onDone={onDone} />)
      expect(container.querySelector<HTMLElement>('.moment__half--left')?.style.transform).toContain('rotate(9deg)')
      expect(play).not.toHaveBeenCalled()
      await run(UNLOCK_MS)
      expect(onReveal).toHaveBeenCalledTimes(1)
      expect(onDone).toHaveBeenCalledTimes(1)
    })
  })

  describe('solution', () => {
    const walkthrough = 'La llamada entró a las 3:12.\nEl revisor no vio a nadie.'

    const paras = walkthrough.split('\n')
    const told = (container: HTMLElement) => [...container.querySelectorAll('.moment__walk p')].map((p) => p.children[0].textContent)

    it('peels both strips, shows the answer, types the walkthrough out, holds it and finishes', async () => {
      const onDone = vi.fn()
      const { container } = render(<TapeMoment kind="solution" stage={stage({ number: 2, solution: 'Desde la cabina de la estación', walkthrough })} attemptsLeft={3} onDone={onDone} />)
      expect(screen.getByText('Solución · Etapa 2 de 3')).toBeInTheDocument()
      expect(screen.getByText('¿Desde qué teléfono se hizo la llamada?')).toBeInTheDocument()
      expect(screen.getByRole('article', { name: 'Desde la cabina de la estación' })).toBeInTheDocument()
      // Read whole by assistive tech from the start, with no heading of its own on the sheet.
      expect(screen.getByRole('region', { name: 'Cómo se llega' })).toHaveTextContent(paras.join(''))
      expect(screen.queryByText('Cómo se llega')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cerrar · OK' })).toHaveFocus()
      await run(1)
      expect(play).toHaveBeenCalledWith('tapeSlap')
      await run(OPENING_MS)
      expect(play).toHaveBeenCalledWith('tapePeel', expect.any(Number))
      expect(told(container)).toEqual(['', ''])
      // Part way through the first paragraph; what is left still holds its place.
      await run(1200)
      const [first] = told(container)
      expect(first).not.toBe('')
      expect(paras[0].startsWith(first as string)).toBe(true)
      expect(container.querySelector('.moment__walk p')).toHaveTextContent(paras[0])
      expect(play).toHaveBeenCalledWith('key')
      const { total } = solutionPace(paras, false)
      await run(total - 3000)
      expect(told(container)).toEqual(paras)
      expect(onDone).not.toHaveBeenCalled()
      await run(3000)
      expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('a text too long for the sheet steps down, follows itself, and is read back with the arrows once told', async () => {
      const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(900)
      const client = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300)
      const rects = vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{ bottom: 40, height: 20 }] as unknown as DOMRectList)
      const arrow = (key: string) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true })))
      const { container } = render(<TapeMoment kind="solution" stage={stage({ solution: 'S', walkthrough })} attemptsLeft={3} onDone={() => undefined} />)
      const box = container.querySelector<HTMLElement>('.moment__walk') as HTMLElement
      expect(box.dataset.size).toBe('sm')
      arrow('ArrowDown')
      expect(box.scrollTop).toBe(0)
      await run(OPENING_MS + 1500)
      expect(box.scrollTop).toBeGreaterThan(0)
      await run(solutionPace(paras, true).total - 4000)
      expect(told(container)).toEqual(paras)
      box.scrollTop = 500
      arrow('ArrowUp')
      expect(box.scrollTop).toBe(320)
      arrow('ArrowDown')
      expect(box.scrollTop).toBe(500)
      for (const spy of [height, client, rects]) spy.mockRestore()
    })

    it('stops typing when it is closed half way', async () => {
      const { unmount } = render(<TapeMoment kind="solution" stage={stage({ solution: 'S', walkthrough })} attemptsLeft={3} onDone={() => undefined} />)
      await run(OPENING_MS + 1500)
      unmount()
      play.mockClear()
      await run(5000)
      expect(play).not.toHaveBeenCalled()
    })

    it('shows the solution alone, for less long, when there is no walkthrough or question', async () => {
      const onDone = vi.fn()
      render(<TapeMoment kind="solution" stage={stage({ solution: 'Fue el mayordomo', challenge: { type: 'culpritSelection' } as never })} attemptsLeft={3} onDone={onDone} />)
      expect(screen.getByText('Fue el mayordomo')).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Cómo se llega' })).not.toBeInTheDocument()
      expect(screen.queryByText('¿Desde qué teléfono se hizo la llamada?')).not.toBeInTheDocument()
      await run(OPENING_MS + ANSWER_ONLY_MS + 1000)
      expect(onDone).toHaveBeenCalledTimes(1)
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

    it('under reduced motion drops the strips and the timer, and brings the paragraphs in without typing', async () => {
      reducedMotion(true)
      const onDone = vi.fn()
      const { container } = render(<TapeMoment kind="solution" stage={stage({ solution: 'S', walkthrough })} attemptsLeft={3} onDone={onDone} />)
      expect(container.querySelector<HTMLElement>('.moment__seal')?.style.display).toBe('none')
      expect(container.querySelector<HTMLElement>('.moment__answer')?.style.opacity).toBe('1')
      expect(container.querySelector<HTMLElement>('.moment__timer')?.style.display).toBe('none')
      await run(1400)
      expect(told(container)).toEqual([paras[0], ''])
      expect(play).not.toHaveBeenCalled()
      await run(solutionPace(paras, false).total)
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
      await run(ACCUSATION_MS)
      expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('lets the wall change behind it only once the wide strip has landed, and once', async () => {
      const onReveal = vi.fn()
      render(<TapeMoment kind="accusation" attemptsLeft={3} onReveal={onReveal} onDone={() => undefined} />)
      await run(1300)
      expect(onReveal).not.toHaveBeenCalled()
      await run(100)
      expect(onReveal).toHaveBeenCalledTimes(1)
      await run(ACCUSATION_MS)
      expect(onReveal).toHaveBeenCalledTimes(1)
    })

    it('does not change the wall once it is taken off it', async () => {
      const onReveal = vi.fn()
      const { unmount } = render(<TapeMoment kind="accusation" attemptsLeft={3} onReveal={onReveal} onDone={() => undefined} />)
      await run(200)
      unmount()
      await run(ACCUSATION_MS)
      expect(onReveal).not.toHaveBeenCalled()
    })

    it('says one attempt in the singular, and under reduced motion shows the tape still', async () => {
      reducedMotion(true)
      const onDone = vi.fn()
      const onReveal = vi.fn()
      const { container } = render(<TapeMoment kind="accusation" attemptsLeft={1} onReveal={onReveal} onDone={onDone} />)
      expect(screen.getByText('Empieza la acusación · 1 intento')).toBeInTheDocument()
      expect(container.querySelector<HTMLElement>('.moment__hero')?.style.opacity).toBe('1')
      expect(play).not.toHaveBeenCalled()
      await run(ACCUSATION_MS)
      expect(onReveal).toHaveBeenCalledTimes(1)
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
      await run(ACCUSATION_MS)
      expect(onDone).not.toHaveBeenCalled()
    })
  })
})
