import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { FinaleSheet } from './FinaleSheet'

const original = window.matchMedia
/** jsdom's stand-in matches any query without a width: say which motion preference each test is about. */
const motion = (reduced: boolean) =>
  (window.matchMedia = ((q: string) => ({ ...original(q), matches: /reduced-motion/.test(q) ? reduced : original(q).matches })) as typeof window.matchMedia)

beforeEach(() => motion(false))
afterEach(() => {
  window.matchMedia = original
  Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
})

const base = { culprit: { name: 'Don Aurelio', imageUrl: 'a.png' }, accused: [], loading: false, failed: false, onRetry: () => {}, onClose: () => {} }

describe('FinaleSheet', () => {
  it('solved, live: lights the culprit behind bars, says how many tries it took, tells how it was and buzzes once', async () => {
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    const onClose = vi.fn()
    render(<FinaleSheet {...base} kind="solved" accused={['Elvira']} walkthrough={'Primero.\nSegundo.'} live onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Caso resuelto' })
    expect(dialog).toHaveClass('is-live', 'fsheet--solved')
    expect(dialog).toHaveTextContent('Fue Don Aurelio.')
    expect(dialog).toHaveClass('is-dark')
    expect(buzz).not.toHaveBeenCalled()
    expect(screen.getByAltText('Culpable').getAttribute('src')).toMatch(/plate-brass/)
    expect(dialog).toHaveTextContent('Acertasteis al segundo intento')
    expect(dialog).toHaveTextContent('Antes: Elvira')
    expect(screen.getByRole('heading', { name: 'Así fue' })).toBeInTheDocument()
    expect(screen.getByText('Primero.')).toBeInTheDocument()
    expect(screen.getByText('Segundo.')).toBeInTheDocument()
    await waitFor(() => expect(buzz).toHaveBeenCalledWith([120, 60, 120, 60, 320]))
    await waitFor(() => expect(dialog).not.toHaveClass('is-dark'), { timeout: 2000 })
    expect(buzz).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('exhausted, reopened: no buzz, the attempts used up and everyone accused', () => {
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    render(<FinaleSheet {...base} kind="exhausted" accused={['Elvira', 'Ramón', 'Mercedes']} walkthrough="Así." live={false} />)
    const dialog = screen.getByRole('dialog', { name: 'Caso sin resolver' })
    expect(dialog).not.toHaveClass('is-live')
    expect(document.querySelector('.cell-light')).not.toBeInTheDocument()
    expect(screen.getByAltText('Culpable').getAttribute('src')).toMatch(/plate-enamel/)
    expect(dialog).toHaveTextContent('Tres tiros, tres fallos')
    expect(dialog).toHaveTextContent('Acusasteis a Elvira, Ramón y Mercedes')
    expect(buzz).not.toHaveBeenCalled()
  })

  it('live, keeps the cell dark until the culprit has been read', async () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(<FinaleSheet {...base} kind="solved" loading live />)
      await act(() => vi.advanceTimersByTimeAsync(1200))
      expect(screen.getByRole('dialog')).toHaveClass('is-dark')
      rerender(<FinaleSheet {...base} kind="solved" live />)
      await act(() => vi.advanceTimersByTimeAsync(150))
      expect(document.querySelector<HTMLElement>('.cell-light')?.dataset.step).toMatch(/lamp|dip/)
      await act(() => vi.advanceTimersByTimeAsync(2000))
      expect(document.querySelector('.cell-light')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('live, under reduced motion: opens lit and still buzzes', () => {
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    motion(true)
    render(<FinaleSheet {...base} kind="exhausted" live />)
    expect(screen.getByRole('dialog')).not.toHaveClass('is-dark')
    expect(buzz).toHaveBeenCalledWith([200])
  })

  it('says the story is on its way, and offers a retry when it cannot be read', async () => {
    const onRetry = vi.fn()
    const { rerender } = render(<FinaleSheet {...base} kind="closed" loading live={false} />)
    expect(screen.getByRole('status')).toHaveTextContent('Leyendo la confesión…')
    rerender(<FinaleSheet {...base} culprit={undefined} kind="closed" failed onRetry={onRetry} live={false} />)
    expect(screen.getByRole('alert')).toHaveTextContent('La confesión no llega.')
    expect(screen.getByRole('dialog')).toHaveTextContent('Sin identificar')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalled()
  })
})
