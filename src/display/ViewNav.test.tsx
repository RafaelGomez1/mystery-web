import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ViewNav } from './ViewNav'

describe('ViewNav', () => {
  it('exposes two tabs with the current one selected and focusable', () => {
    render(<ViewNav view="board" onSelect={() => undefined} legend={false} />)
    const board = screen.getByRole('tab', { name: /Tablero/ })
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
    const board = screen.getByRole('tab', { name: /Tablero/ })
    board.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(onSelect).toHaveBeenLastCalledWith('evidences')
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(onSelect).toHaveBeenLastCalledWith('board')
    await userEvent.keyboard('{ArrowLeft}')
    expect(onSelect).toHaveBeenLastCalledWith('evidences')
  })

  it('ignores other keys', async () => {
    const onSelect = vi.fn()
    render(<ViewNav view="board" onSelect={onSelect} legend={false} />)
    screen.getByRole('tab', { name: /Tablero/ }).focus()
    await userEvent.keyboard('a')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('moves focus into the panel on ArrowDown', async () => {
    render(
      <>
        <ViewNav view="board" onSelect={() => undefined} legend={false} />
        <div className="display__panel">
          <button disabled>no</button>
          <button>entrar</button>
        </div>
      </>,
    )
    screen.getByRole('tab', { name: /Tablero/ }).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'entrar' })).toHaveFocus()
  })

  it('moves down to the view entry the board marks', async () => {
    render(
      <>
        <ViewNav view="board" onSelect={() => undefined} legend={false} />
        <div className="display__panel">
          <button data-view-entry>primero</button>
          <button>otro</button>
        </div>
      </>,
    )
    screen.getByRole('tab', { name: /Tablero/ }).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'primero' })).toHaveFocus()
  })
})
