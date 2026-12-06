import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Column } from './displayModel'
import { CharacterBoard } from './CharacterBoard'

const col = (id: string, name: string, notes: string[] = []): Column => ({
  id,
  name,
  imageUrl: `${id}.png`,
  notes: notes.map((text, i) => ({ id: `${id}-${i}`, text })),
})

const base = { general: [], compact: false, onRetry: () => undefined }

describe('CharacterBoard', () => {
  it('says it is hanging the cork while loading, never "empty"', () => {
    render(<CharacterBoard {...base} columns={[]} status="loading" />)
    expect(screen.getAllByText('Colgando el corcho…').length).toBeGreaterThan(0)
    expect(screen.queryByText('El corcho está vacío')).not.toBeInTheDocument()
  })

  it('offers a retry when the board could not be read', async () => {
    const onRetry = vi.fn()
    render(<CharacterBoard {...base} columns={[]} status="error" onRetry={onRetry} />)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a colgar el corcho' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('treats the first complete read as a baseline: nothing drops in or is highlighted', () => {
    const { container } = render(<CharacterBoard {...base} columns={[col('a', 'Ana', ['uno']), col('b', 'Bruno')]} status="ready" />)
    expect(container.querySelectorAll('.slip.is-new')).toHaveLength(0)
    expect(container.querySelectorAll('.wall-col.is-changed')).toHaveLength(0)
  })

  it('drops a new note in, highlights its character, and clears both after 5 seconds even if data changes again', () => {
    vi.useFakeTimers()
    const first = [col('a', 'Ana', ['uno']), col('b', 'Bruno')]
    const { container, rerender } = render(<CharacterBoard {...base} columns={first} status="ready" />)
    const second = [col('a', 'Ana', ['uno']), col('b', 'Bruno', ['nueva'])]
    rerender(<CharacterBoard {...base} columns={second} status="ready" />)
    expect(container.querySelectorAll('.slip.is-new')).toHaveLength(1)
    expect(container.querySelectorAll('.wall-col.is-changed')).toHaveLength(1)
    // A later read with the same content but new object identity must not cancel the clean-up.
    act(() => void vi.advanceTimersByTime(2000))
    rerender(<CharacterBoard {...base} columns={second.map((c) => ({ ...c }))} status="ready" />)
    act(() => void vi.advanceTimersByTime(3500))
    expect(container.querySelectorAll('.slip.is-new')).toHaveLength(0)
    expect(container.querySelectorAll('.wall-col.is-changed')).toHaveLength(0)
    vi.useRealTimers()
  })

  it('opens a character full size and gives focus back on Escape', async () => {
    render(<CharacterBoard {...base} columns={[col('a', 'Ana', ['nota larga de Ana'])]} status="ready" />)
    const photo = screen.getByRole('button', { name: 'Ver las notas de Ana' })
    await userEvent.click(photo)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(photo).toHaveFocus()
  })
})
