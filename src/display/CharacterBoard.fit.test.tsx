import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Column } from './displayModel'
import { CharacterBoard } from './CharacterBoard'

const col = (id: string, name: string, notes: string[] = [], imageUrl: string | undefined = `${id}.png`): Column => ({
  id,
  name,
  imageUrl,
  notes: notes.map((text, i) => ({ id: `${id}-${i}`, text })),
})
const base = { general: [], compact: false, onRetry: () => undefined }
const three = [col('a', 'Ana'), col('b', 'Bruno'), col('c', 'Carla')]

const proto = HTMLElement.prototype
const saved = {
  scrollHeight: Object.getOwnPropertyDescriptor(proto, 'scrollHeight'),
  clientHeight: Object.getOwnPropertyDescriptor(proto, 'clientHeight'),
}

/** jsdom has no layout: decide per element whether it "overflows". */
function mockOverflow(over: (el: HTMLElement) => boolean) {
  Object.defineProperty(proto, 'scrollHeight', { configurable: true, get(this: HTMLElement) { return over(this) ? 500 : 0 } })
  Object.defineProperty(proto, 'clientHeight', { configurable: true, get() { return 100 } })
}
const scaleOf = (el: HTMLElement) => Number(el.closest<HTMLElement>('.wall')?.style.getPropertyValue('--board-scale') ?? 1)
const colsOf = (el: HTMLElement) => el.closest('.wall')?.querySelectorAll('.wall-col').length ?? 0

afterEach(() => {
  for (const [key, d] of Object.entries(saved)) {
    if (d) Object.defineProperty(proto, key, d)
    else delete (proto as unknown as Record<string, unknown>)[key]
  }
  vi.useRealTimers()
})

describe('CharacterBoard fitting and paging', () => {
  it('shrinks type step by step until the wall fits, never paging when it does', () => {
    mockOverflow((el) => el.classList.contains('wall') && scaleOf(el) > 0.84)
    const { container } = render(<CharacterBoard {...base} columns={three} status="ready" />)
    const wall = container.querySelector('.wall') as HTMLElement
    expect(wall.style.getPropertyValue('--board-scale')).toBe('0.8')
    expect(wall).not.toHaveAttribute('data-tight')
    expect(container.querySelectorAll('.wall-col')).toHaveLength(3)
    expect(screen.queryByText(/Sospechosos/)).not.toBeInTheDocument()
  })

  it('splits into pages when even the smallest type does not fit, and shows a pager', () => {
    mockOverflow((el) => el.classList.contains('wall') && colsOf(el) > 2)
    const { container } = render(<CharacterBoard {...base} columns={three} status="ready" />)
    expect(container.querySelectorAll('.wall-col')).toHaveLength(2)
    expect(screen.getByText('Sospechosos 1 a 2 de 3')).toBeInTheDocument()
  })

  it('flags the board as tight when one character per page still overflows', () => {
    mockOverflow((el) => el.classList.contains('wall'))
    const { container } = render(<CharacterBoard {...base} columns={three} status="ready" />)
    expect(container.querySelector('.wall')).toHaveAttribute('data-tight', 'true')
    expect(container.querySelectorAll('.wall-col')).toHaveLength(1)
    expect(screen.getByText('Sospechosos 1 a 1 de 3')).toBeInTheDocument()
  })

  it('measures inner [data-fit] blocks too, and restarts the fit when the container is resized', () => {
    let fire: () => void = () => undefined
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          fire = cb
        }
        observe() {}
        disconnect() {}
      },
    )
    mockOverflow((el) => el.classList.contains('sheet') && scaleOf(el) > 0.94)
    const { container } = render(<CharacterBoard {...base} columns={three} status="ready" />)
    const wall = container.querySelector('.wall') as HTMLElement
    expect(wall.style.getPropertyValue('--board-scale')).toBe('0.9')
    mockOverflow(() => false)
    Object.defineProperty(wall, 'clientWidth', { configurable: true, value: 1920 })
    act(() => fire())
    expect(wall.style.getPropertyValue('--board-scale')).toBe('1')
    vi.unstubAllGlobals()
  })

  it('auto-pages every 12 seconds and wraps around', () => {
    vi.useFakeTimers()
    mockOverflow((el) => el.classList.contains('wall') && colsOf(el) > 2)
    render(<CharacterBoard {...base} columns={three} status="ready" />)
    expect(screen.getByText('Sospechosos 1 a 2 de 3')).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(12_000))
    expect(screen.getByText('Sospechosos 3 a 3 de 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver las notas de Carla' })).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(12_000))
    expect(screen.getByText('Sospechosos 1 a 2 de 3')).toBeInTheDocument()
  })

  it('pauses paging while a character is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    mockOverflow((el) => el.classList.contains('wall') && colsOf(el) > 2)
    render(<CharacterBoard {...base} columns={three} status="ready" />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver las notas de Ana' }))
    act(() => void vi.advanceTimersByTime(30_000))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Volver al tablero' }))
    expect(screen.getByText('Sospechosos 1 a 2 de 3')).toBeInTheDocument()
  })

  it('moves between photos with the arrow keys, turning the page past the edges', async () => {
    mockOverflow((el) => el.classList.contains('wall') && colsOf(el) > 2)
    render(<CharacterBoard {...base} columns={three} status="ready" />)
    screen.getByRole('button', { name: 'Ver las notas de Ana' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Ver las notas de Bruno' })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByText('Sospechosos 3 a 3 de 3')).toBeInTheDocument()
    screen.getByRole('button', { name: 'Ver las notas de Carla' }).focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByText('Sospechosos 1 a 2 de 3')).toBeInTheDocument()
  })

  it('does not page on arrows when everything is on one page, and ArrowUp goes to the view tab', async () => {
    render(
      <>
        <button role="tab" aria-selected="true">Tablero</button>
        <CharacterBoard {...base} columns={three} status="ready" />
      </>,
    )
    const ana = screen.getByRole('button', { name: 'Ver las notas de Ana' })
    ana.focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(ana).toHaveFocus()
    screen.getByRole('button', { name: 'Ver las notas de Carla' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Ver las notas de Carla' })).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    expect(screen.getByRole('tab')).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
  })

  it('compact screens keep all characters on one scrolling board and never show a pager', () => {
    mockOverflow(() => true)
    const { container } = render(<CharacterBoard {...base} compact columns={three} status="ready" />)
    expect(container.querySelector('.wall')).toHaveClass('wall--compact')
    expect(container.querySelectorAll('.wall-col')).toHaveLength(3)
    expect(screen.queryByText(/Sospechosos/)).not.toBeInTheDocument()
  })

  describe('with a changed character on another page', () => {
    beforeEach(() => mockOverflow((el) => el.classList.contains('wall') && colsOf(el) > 2))

    it('pins the changed character into view, then releases it after 5 seconds', () => {
      vi.useFakeTimers()
      const { rerender, container } = render(<CharacterBoard {...base} columns={three} status="ready" />)
      expect(screen.queryByRole('button', { name: 'Ver las notas de Carla' })).not.toBeInTheDocument()
      rerender(<CharacterBoard {...base} columns={[three[0], three[1], col('c', 'Carla', ['pista nueva'])]} status="ready" />)
      expect(screen.getByRole('button', { name: 'Ver las notas de Carla' })).toBeInTheDocument()
      expect(container.querySelector('.wall-col.is-changed')).toHaveTextContent('Carla')
      expect(screen.getByText('pista nueva')).toBeInTheDocument()
      act(() => void vi.advanceTimersByTime(5000))
      expect(container.querySelector('.is-changed')).toBeNull()
    })
  })
})

describe('CharacterBoard content', () => {
  it('lists general notes, marking a new one, and an empty-state when there are none', () => {
    const { rerender, container } = render(<CharacterBoard {...base} columns={three} general={[]} status="ready" />)
    expect(screen.getByText('Todavía no hay notas generales.')).toBeInTheDocument()
    rerender(<CharacterBoard {...base} columns={three} general={[{ id: 'g1', text: 'Nota global' }]} status="ready" />)
    expect(screen.getByText('Nota global')).toHaveClass('is-new')
    expect(container.querySelectorAll('.sheet__list li')).toHaveLength(1)
  })

  it('says "empty" only when ready with no characters', () => {
    render(<CharacterBoard {...base} columns={[]} status="ready" />)
    expect(screen.getByText('El corcho está vacío')).toBeInTheDocument()
  })

  it('marks long notes and lists each character\'s notes under their photo', () => {
    const long = 'x'.repeat(130)
    const { container } = render(<CharacterBoard {...base} columns={[col('a', 'Ana', ['corta', long])]} status="ready" />)
    const slips = container.querySelectorAll('.slip')
    expect(slips).toHaveLength(2)
    expect(slips[0]).not.toHaveClass('slip--long')
    expect(slips[1]).toHaveClass('slip--long')
    expect(screen.getByRole('list', { name: 'Notas de Ana' })).toBeInTheDocument()
  })

  it('replaces a missing or broken photo with a placeholder', () => {
    const { container } = render(<CharacterBoard {...base} columns={[col('a', 'Ana', [], ''), col('b', 'Bruno')]} status="ready" />)
    expect(container.querySelectorAll('.polaroid__photo--missing[data-label="Sin foto"]')).toHaveLength(1)
    const img = container.querySelector('img') as HTMLImageElement
    fireEvent.error(img)
    expect(container.querySelectorAll('.polaroid__photo--missing[data-label="Sin foto"]')).toHaveLength(2)
  })

  it('shows the focused character with their notes, or "Sin notas", and closes with its button', async () => {
    render(<CharacterBoard {...base} columns={[col('a', 'Ana', ['una nota']), col('b', 'Bruno')]} status="ready" />)
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Ana' }))
    const dialog = screen.getByRole('dialog', { name: 'Notas de Ana' })
    expect(dialog).toHaveTextContent('una nota')
    await userEvent.click(screen.getByRole('button', { name: 'Volver al tablero' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Bruno' }))
    expect(screen.getByText('Sin notas')).toBeInTheDocument()
    await userEvent.keyboard('{Backspace}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ignores other keys while a character is open', async () => {
    render(<CharacterBoard {...base} columns={[col('a', 'Ana')]} status="ready" />)
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Ana' }))
    await userEvent.keyboard('a')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('does not treat a loading-then-ready read as new notes, and highlights an edited note', () => {
    const { rerender, container } = render(<CharacterBoard {...base} columns={[]} status="loading" />)
    rerender(<CharacterBoard {...base} columns={[col('a', 'Ana', ['uno'])]} status="ready" />)
    expect(container.querySelector('.is-new')).toBeNull()
    rerender(<CharacterBoard {...base} columns={[col('a', 'Ana', ['uno editado'])]} status="ready" />)
    expect(container.querySelector('.wall-col.is-changed')).toHaveTextContent('Ana')
  })

  it('ignores sideways arrows when no photo has focus', () => {
    const { container } = render(<CharacterBoard {...base} columns={three} status="ready" />)
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(container.querySelector('.wall-cols') as Element, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: 'Ver las notas de Ana' })).not.toHaveFocus()
  })
})
