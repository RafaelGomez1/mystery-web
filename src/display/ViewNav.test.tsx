import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ViewNav } from './ViewNav'

describe('ViewNav', () => {
  it('exposes two tabs with the current one selected and focusable', () => {
    render(<ViewNav view="board" onSelect={() => undefined} legend={false} />)
    const board = screen.getByRole('tab', { name: /Corcho/ })
    const proofs = screen.getByRole('tab', { name: /Pruebas/ })
    expect(board).toHaveAttribute('aria-selected', 'true')
    expect(board).toHaveAttribute('tabindex', '0')
    expect(proofs).toHaveAttribute('aria-selected', 'false')
    expect(proofs).toHaveAttribute('tabindex', '-1')
  })

  it('shows the controller legend only when asked', () => {
    const { rerender } = render(<ViewNav view="board" onSelect={() => undefined} legend={false} />)
    expect(screen.queryByText(/Con el mando/)).not.toBeInTheDocument()
    rerender(<ViewNav view="board" onSelect={() => undefined} legend />)
    expect(screen.getByText(/Con el mando/)).toBeInTheDocument()
  })

  it('selects on click', async () => {
    const onSelect = vi.fn()
    render(<ViewNav view="board" onSelect={onSelect} legend={false} />)
    await userEvent.click(screen.getByRole('tab', { name: /Pruebas/ }))
    expect(onSelect).toHaveBeenCalledWith('evidences')
  })

  it('moves with the arrow keys, wrapping around, and focuses the new tab', async () => {
    const onSelect = vi.fn()
    render(<ViewNav view="board" onSelect={onSelect} legend={false} />)
    const board = screen.getByRole('tab', { name: /Corcho/ })
    board.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(onSelect).toHaveBeenLastCalledWith('evidences')
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(onSelect).toHaveBeenLastCalledWith('board')
    await userEvent.keyboard('{ArrowLeft}')
    expect(onSelect).toHaveBeenLastCalledWith('evidences')
  })

  it('takes the focus ring along when the wall changes view by itself, but only from another tab', () => {
    const nav = (view: 'board' | 'evidences') => (
      <>
        <ViewNav view={view} onSelect={() => undefined} legend={false} />
        <button>carta</button>
      </>
    )
    const { rerender } = render(nav('board'))
    screen.getByRole('tab', { name: /Corcho/ }).focus()
    rerender(nav('evidences'))
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveFocus()
    screen.getByText('carta').focus()
    rerender(nav('board'))
    expect(screen.getByText('carta')).toHaveFocus()
  })

  it('ignores other keys', async () => {
    const onSelect = vi.fn()
    render(<ViewNav view="board" onSelect={onSelect} legend={false} />)
    screen.getByRole('tab', { name: /Corcho/ }).focus()
    await userEvent.keyboard('a')
    expect(onSelect).not.toHaveBeenCalled()
  })
})
