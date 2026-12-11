import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { FinaleSheet } from './FinaleSheet'

afterEach(() => Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true }))

const base = { culprit: { name: 'Don Aurelio', imageUrl: 'a.png' }, accused: [], loading: false, failed: false, onRetry: () => {}, onClose: () => {} }

describe('FinaleSheet', () => {
  it('solved, live: stamps the culprit, says how many tries it took, tells how it was and buzzes once', async () => {
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    const onClose = vi.fn()
    render(<FinaleSheet {...base} kind="solved" accused={['Elvira']} walkthrough={'Primero.\nSegundo.'} live onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Caso resuelto' })
    expect(dialog).toHaveClass('is-live', 'fsheet--solved')
    expect(dialog).toHaveTextContent('Fue Don Aurelio.')
    expect(dialog).toHaveTextContent('Culpable')
    expect(dialog).toHaveTextContent('Acertasteis al segundo intento')
    expect(dialog).toHaveTextContent('Antes: Elvira')
    expect(screen.getByRole('heading', { name: 'Así fue' })).toBeInTheDocument()
    expect(screen.getByText('Primero.')).toBeInTheDocument()
    expect(screen.getByText('Segundo.')).toBeInTheDocument()
    expect(buzz).toHaveBeenCalledWith([120, 60, 120, 60, 320])
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('exhausted, reopened: no buzz, the attempts used up and everyone accused', () => {
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    render(<FinaleSheet {...base} kind="exhausted" accused={['Elvira', 'Ramón', 'Mercedes']} walkthrough="Así." live={false} />)
    const dialog = screen.getByRole('dialog', { name: 'Caso sin resolver' })
    expect(dialog).not.toHaveClass('is-live')
    expect(dialog).toHaveTextContent('Se han gastado los 3 intentos')
    expect(dialog).toHaveTextContent('Acusasteis a Elvira, Ramón y Mercedes')
    expect(buzz).not.toHaveBeenCalled()
  })

  it('says the story is on its way, and offers a retry when it cannot be read', async () => {
    const onRetry = vi.fn()
    const { rerender } = render(<FinaleSheet {...base} kind="closed" loading live={false} />)
    expect(screen.getByRole('status')).toHaveTextContent('Leyendo cómo fue…')
    rerender(<FinaleSheet {...base} culprit={undefined} kind="closed" failed onRetry={onRetry} live={false} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No hemos podido leer quién fue.')
    expect(screen.getByRole('dialog')).toHaveTextContent('Sin identificar')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalled()
  })
})
