import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvestigationState } from '../api/client'
import { Takeover } from './Takeover'

const state = (over: Partial<InvestigationState> = {}, hints: object[] = []) =>
  ({
    accusationAttemptsLeft: 2,
    currentStage: {
      id: 's1',
      number: 1,
      title: 'T',
      totalStages: 2,
      solution: 'Fue el mayordomo',
      hints,
    },
    ...over,
  }) as unknown as InvestigationState

const hints = [
  { id: 'h1', number: 1, text: 'Primera', revealed: true },
  { id: 'h2', number: 2, text: 'Segunda pista', revealed: true },
  { id: 'h3', number: 3, text: 'Oculta', revealed: false },
]

describe('Takeover', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows the latest revealed hint with its number', () => {
    render(<Takeover kind="hint" state={state({}, hints)} onDismiss={() => undefined} />)
    expect(screen.getByText('Pista 2')).toBeInTheDocument()
    expect(screen.getByText('Segunda pista')).toBeInTheDocument()
    expect(screen.queryByText('Oculta')).not.toBeInTheDocument()
  })

  it('falls back to a generic label when no hint is revealed or there is no state', () => {
    render(<Takeover kind="hint" onDismiss={() => undefined} />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.queryByText(/Pista \d/)).not.toBeInTheDocument()
  })

  it('shows the solution', () => {
    render(<Takeover kind="solution" state={state()} onDismiss={() => undefined} />)
    expect(screen.getByText('Solución')).toBeInTheDocument()
    expect(screen.getByText('Fue el mayordomo')).toBeInTheDocument()
  })

  it('shows a wrong stamp with the attempts left, singular and plural', () => {
    const { rerender } = render(<Takeover kind="wrong" state={state({ accusationAttemptsLeft: 2 })} onDismiss={() => undefined} />)
    expect(screen.getByText('Erróneo')).toBeInTheDocument()
    expect(screen.getByText('Quedan 2 intentos')).toBeInTheDocument()
    rerender(<Takeover kind="wrong" state={state({ accusationAttemptsLeft: 1 })} onDismiss={() => undefined} />)
    expect(screen.getByText('Queda 1 intento')).toBeInTheDocument()
  })

  it('says no attempts remain, or nothing when the count is unknown', () => {
    const { rerender } = render(<Takeover kind="wrong" state={state({ accusationAttemptsLeft: 0 })} onDismiss={() => undefined} />)
    expect(screen.getByText('No quedan intentos')).toBeInTheDocument()
    rerender(<Takeover kind="wrong" state={state({ accusationAttemptsLeft: undefined })} onDismiss={() => undefined} />)
    expect(screen.queryByText(/intento/)).not.toBeInTheDocument()
  })

  it('shows the solved stamp', () => {
    render(<Takeover kind="solved" onDismiss={() => undefined} />)
    expect(screen.getByText('Caso cerrado')).toBeInTheDocument()
    expect(screen.getByText('Habéis señalado al culpable.')).toBeInTheDocument()
  })

  it('moves focus to the close button and gives it back on unmount', () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    const { unmount } = render(<Takeover kind="solved" onDismiss={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Cerrar' })).toHaveFocus()
    unmount()
    expect(outside).toHaveFocus()
    outside.remove()
  })

  it('dismisses itself after 6 seconds for short messages', () => {
    const onDismiss = vi.fn()
    render(<Takeover kind="solved" onDismiss={onDismiss} />)
    act(() => void vi.advanceTimersByTime(5900))
    expect(onDismiss).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(200))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('keeps a long hint up longer', () => {
    const long = [{ id: 'h', number: 1, text: 'x'.repeat(100), revealed: true }]
    const onDismiss = vi.fn()
    render(<Takeover kind="hint" state={state({}, long)} onDismiss={onDismiss} />)
    act(() => void vi.advanceTimersByTime(6500))
    expect(onDismiss).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(4000))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('dismisses on click, Escape and Backspace but not on other keys', async () => {
    vi.useRealTimers()
    const onDismiss = vi.fn()
    render(<Takeover kind="solved" onDismiss={onDismiss} />)
    await userEvent.keyboard('a')
    expect(onDismiss).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await userEvent.keyboard('{Backspace}')
    expect(onDismiss).toHaveBeenCalledTimes(2)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onDismiss).toHaveBeenCalledTimes(3)
  })

  it('shows an empty solution body when the stage has none, and restores nothing if the old focus is gone', () => {
    const gone = document.createElement('button')
    document.body.appendChild(gone)
    gone.focus()
    const { unmount } = render(<Takeover kind="solution" state={state({ currentStage: { hints: [] } } as never)} onDismiss={() => undefined} />)
    expect(screen.getByText('Solución')).toBeInTheDocument()
    gone.remove()
    expect(() => unmount()).not.toThrow()
  })
})
