import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VerdictSheet } from './VerdictSheet'

afterEach(() => Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true }))

describe('VerdictSheet', () => {
  it('solved: stamps the case, shows the culprit and buzzes once', async () => {
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    const onDismiss = vi.fn()
    render(<VerdictSheet kind="solved" culprit={{ id: 'c3', name: 'Don Aurelio', imageUrl: 'a.png' }} onDismiss={onDismiss} />)
    const dialog = screen.getByRole('dialog', { name: 'Caso resuelto' })
    expect(dialog).toHaveTextContent('Don Aurelio')
    expect(dialog).toHaveTextContent('Habéis dado con el culpable.')
    expect(buzz).toHaveBeenCalledWith([120, 60, 120, 60, 320])
    await userEvent.click(screen.getByRole('button', { name: 'Seguir' }))
    expect(onDismiss).toHaveBeenCalled()
  })

  it('unsolved: does not name anyone and points to the room screen', () => {
    render(<VerdictSheet kind="exhausted" culprit={{ id: 'c3', name: 'Don Aurelio', imageUrl: 'a.png' }} onDismiss={() => undefined} />)
    const dialog = screen.getByRole('dialog', { name: 'Caso sin resolver' })
    expect(dialog).not.toHaveTextContent('Don Aurelio')
    expect(dialog).toHaveTextContent('Mirad la pantalla de la sala')
  })

  it('dismisses with Escape', () => {
    const onDismiss = vi.fn()
    render(<VerdictSheet kind="solved" onDismiss={onDismiss} />)
    screen.getByRole('dialog').dispatchEvent(new Event('cancel'))
    expect(onDismiss).toHaveBeenCalled()
  })
})
