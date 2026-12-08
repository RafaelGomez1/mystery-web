import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvestigationState } from '../api/client'
import { TAKEOVER_READY_MS, Takeover } from './Takeover'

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

  it('shows the hint the event announced, not a stale newer or older one', () => {
    render(<Takeover kind="hint" hintNumber={1} state={state({}, hints)} onDismiss={() => undefined} />)
    expect(screen.getByText('Primera')).toBeInTheDocument()
    expect(screen.queryByText('Segunda pista')).not.toBeInTheDocument()
  })

  it('shows nothing while the announced hint has not arrived, then shows it without a blank sheet', () => {
    const { rerender } = render(<Takeover kind="hint" hintNumber={2} state={state({}, [hints[0]])} onDismiss={() => undefined} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    rerender(<Takeover kind="hint" hintNumber={2} state={state({}, hints)} onDismiss={() => undefined} />)
    expect(screen.getByText('Segunda pista')).toBeInTheDocument()
  })

  it('is skipped and logged when the text never arrives', () => {
    const onDismiss = vi.fn()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    render(<Takeover kind="hint" onDismiss={onDismiss} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(TAKEOVER_READY_MS))
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('does not skip once the text is there, and keeps the clock from the final text', () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<Takeover kind="solution" state={state({ currentStage: { hints: [] } } as never)} onDismiss={onDismiss} />)
    act(() => vi.advanceTimersByTime(TAKEOVER_READY_MS - 100))
    rerender(<Takeover kind="solution" state={state()} onDismiss={onDismiss} />)
    act(() => vi.advanceTimersByTime(1000))
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('shows the solution', () => {
    render(<Takeover kind="solution" state={state()} onDismiss={() => undefined} />)
    expect(screen.getByText('Solución')).toBeInTheDocument()
    expect(screen.getByText('Fue el mayordomo')).toBeInTheDocument()
  })

  it('moves focus to the close button and gives it back on unmount', () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    const { unmount } = render(<Takeover kind="solution" state={state()} onDismiss={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Cerrar' })).toHaveFocus()
    unmount()
    expect(outside).toHaveFocus()
    outside.remove()
  })

  it('dismisses itself after 6 seconds for short messages', () => {
    const onDismiss = vi.fn()
    render(<Takeover kind="solution" state={state()} onDismiss={onDismiss} />)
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
    render(<Takeover kind="solution" state={state()} onDismiss={onDismiss} />)
    await userEvent.keyboard('a')
    expect(onDismiss).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await userEvent.keyboard('{Backspace}')
    expect(onDismiss).toHaveBeenCalledTimes(2)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onDismiss).toHaveBeenCalledTimes(3)
  })

  it('restores nothing if the old focus is gone', () => {
    const gone = document.createElement('button')
    document.body.appendChild(gone)
    gone.focus()
    const { unmount } = render(<Takeover kind="solution" state={state()} onDismiss={() => undefined} />)
    expect(screen.getByText('Solución')).toBeInTheDocument()
    gone.remove()
    expect(() => unmount()).not.toThrow()
  })
})
