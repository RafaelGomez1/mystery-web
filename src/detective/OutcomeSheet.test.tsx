import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Character } from '../api/client'
import { OutcomeSheet } from './OutcomeSheet'

const ana: Character = { id: 'c1', name: 'Ana Ruiz', imageUrl: 'ana.png' }

describe('OutcomeSheet', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('stamps a wrong accusation and names the accused with their portrait', () => {
    const { container } = render(<OutcomeSheet outcome={{ kind: 'wrong', characterId: 'c1' }} accused={ana} onDismiss={() => undefined} />)
    expect(screen.getByText('Falso')).toHaveClass('dstamp--wrong')
    expect(screen.getByText('Ana Ruiz')).toBeInTheDocument()
    expect(screen.getByText('Habéis señalado a Ana Ruiz, pero no es quien buscáis.')).toBeInTheDocument()
    expect(container.querySelector('img')).toHaveAttribute('src', 'ana.png')
  })

  it('uses an icon when the accused has no portrait', () => {
    const { container } = render(<OutcomeSheet outcome={{ kind: 'wrong' }} accused={{ ...ana, imageUrl: '' }} onDismiss={() => undefined} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('Ana Ruiz')).toBeInTheDocument()
  })

  it('uses an anonymous message when the accused is unknown', () => {
    render(<OutcomeSheet outcome={{ kind: 'wrong' }} onDismiss={() => undefined} />)
    expect(screen.getByText('Esa no es la persona que buscáis.')).toBeInTheDocument()
  })

  it('celebrates a solved case', () => {
    render(<OutcomeSheet outcome={{ kind: 'solved', characterId: 'c1' }} accused={ana} onDismiss={() => undefined} />)
    expect(screen.getByText('Caso resuelto')).toHaveClass('dstamp--ok')
    expect(screen.getByText('¡Habéis dado con el culpable!')).toBeInTheDocument()
  })

  it('focuses the close button, and restores focus on unmount', () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    const { unmount } = render(<OutcomeSheet outcome={{ kind: 'solved' }} onDismiss={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Cerrar' })).toHaveFocus()
    unmount()
    expect(outside).toHaveFocus()
    outside.remove()
  })

  it('dismisses itself after 6 seconds', () => {
    const onDismiss = vi.fn()
    render(<OutcomeSheet outcome={{ kind: 'solved' }} onDismiss={onDismiss} />)
    act(() => void vi.advanceTimersByTime(5999))
    expect(onDismiss).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('dismisses on the button and on Escape only', async () => {
    vi.useRealTimers()
    const onDismiss = vi.fn()
    render(<OutcomeSheet outcome={{ kind: 'solved' }} onDismiss={onDismiss} />)
    await userEvent.keyboard('a')
    expect(onDismiss).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(onDismiss).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onDismiss).toHaveBeenCalledTimes(2)
  })
})
