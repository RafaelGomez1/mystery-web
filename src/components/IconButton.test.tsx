import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HelpTip } from './HelpTip'
import { IconButton } from './IconButton'
import { IconTrash } from './Icons'

afterEach(() => vi.useRealTimers())

describe('IconButton', () => {
  it('names the action and runs it on click', async () => {
    const onClick = vi.fn()
    render(<IconButton icon={IconTrash} label="Arrancar nota" onClick={onClick} />)
    await userEvent.click(screen.getByRole('button', { name: 'Arrancar nota' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('describes the button only when the tooltip adds something', () => {
    const { rerender } = render(<IconButton icon={IconTrash} label="Quitar" />)
    expect(screen.getByRole('button', { name: 'Quitar' })).not.toHaveAttribute('aria-describedby')
    rerender(<IconButton icon={IconTrash} label="Quitar la nota: texto largo" tip="Quitar" />)
    expect(screen.getByRole('button')).toHaveAccessibleDescription('Quitar')
  })

  it('explains a disabled button in its tooltip', () => {
    render(<IconButton icon={IconTrash} label="Quitar" disabled reason="No tienes rango para esto." />)
    expect(screen.getByRole('button', { name: 'Quitar' })).toBeDisabled()
    expect(screen.getByRole('tooltip')).toHaveTextContent('No tienes rango')
  })

  it('a long-press on touch shows the label and does not run the action', () => {
    vi.useFakeTimers()
    const onClick = vi.fn()
    render(<IconButton icon={IconTrash} label="Cerrar sesión" onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'Cerrar sesión' })
    fireEvent.pointerDown(button, { pointerType: 'touch' })
    act(() => void vi.advanceTimersByTime(500))
    expect(screen.getByRole('tooltip')).toHaveClass('is-shown')
    fireEvent.pointerUp(button, { pointerType: 'touch' })
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
    // The next tap is a normal one.
    fireEvent.pointerDown(button, { pointerType: 'touch' })
    fireEvent.pointerUp(button, { pointerType: 'touch' })
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('a short tap on touch still runs the action', () => {
    vi.useFakeTimers()
    const onClick = vi.fn()
    render(<IconButton icon={IconTrash} label="Quitar" onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'Quitar' })
    fireEvent.pointerDown(button, { pointerType: 'touch' })
    act(() => void vi.advanceTimersByTime(100))
    fireEvent.pointerUp(button, { pointerType: 'touch' })
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('HelpTip', () => {
  it('opens on click and closes with Escape or an outside press', async () => {
    render(
      <div>
        <HelpTip label="Cómo invitar">
          <p>Instrucciones</p>
        </HelpTip>
        <span>fuera</span>
      </div>,
    )
    const button = screen.getByRole('button', { name: 'Cómo invitar' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(button)
    expect(screen.getByRole('note')).toHaveTextContent('Instrucciones')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
    await userEvent.click(button)
    await userEvent.click(screen.getByText('fuera'))
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('keeps the note inside the left edge by sliding it right, never past the right edge', async () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    const at = (left: number) => rect.mockReturnValue({ left, right: left + 320, top: 0, bottom: 0, width: 320, height: 0, x: left, y: 0, toJSON: () => ({}) })
    const tip = (
      <HelpTip label="Cómo invitar">
        <p>Instrucciones</p>
      </HelpTip>
    )
    at(-40)
    const { unmount } = render(tip)
    await userEvent.click(screen.getByRole('button', { name: 'Cómo invitar' }))
    expect(screen.getByRole('note').style.transform).toBe('translateX(52px)')
    unmount()
    at(40)
    render(tip)
    await userEvent.click(screen.getByRole('button', { name: 'Cómo invitar' }))
    expect(screen.getByRole('note').style.transform).toBe('none')
    rect.mockRestore()
  })
})
