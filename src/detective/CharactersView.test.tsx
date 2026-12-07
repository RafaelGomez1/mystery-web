import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Character } from '../api/client'
import { CharactersView } from './CharactersView'

const people: Character[] = [
  { id: 'c1', name: 'Ana Ruiz', imageUrl: 'ana.png' },
  { id: 'c2', name: 'Bruno Gil', imageUrl: '' },
]

const noop = () => undefined

describe('CharactersView', () => {
  it('shows a loading message', () => {
    render(<CharactersView characters={[]} status="loading" onRetry={noop} />)
    expect(screen.getByText('Buscando en el archivo…')).toBeInTheDocument()
  })

  it('offers a retry when characters could not be read', async () => {
    const onRetry = vi.fn()
    render(<CharactersView characters={[]} status="error" onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se han podido cargar los personajes.')
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('says the case has no characters once ready', () => {
    render(<CharactersView characters={[]} status="ready" onRetry={noop} />)
    expect(screen.getByText('Este caso aún no tiene personajes.')).toBeInTheDocument()
  })

  it('lists each character, with a portrait only when there is an image', () => {
    const { container } = render(<CharactersView characters={people} status="ready" onRetry={noop} />)
    expect(screen.getByRole('button', { name: 'Ver a Ana Ruiz' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver a Bruno Gil' })).toBeInTheDocument()
    expect(container.querySelectorAll('.polaroid-d img')).toHaveLength(1)
  })

  describe('character card', () => {
    beforeEach(() => vi.restoreAllMocks())

    it('opens a modal card with the name and closes with the button', async () => {
      render(<CharactersView characters={people} status="ready" onRetry={noop} />)
      await userEvent.click(screen.getByRole('button', { name: 'Ver a Ana Ruiz' }))
      const card = screen.getByRole('dialog', { name: 'Ana Ruiz' })
      expect(card).toHaveTextContent('Ana Ruiz')
      await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('closes when the backdrop is clicked but not when the card body is', async () => {
      render(<CharactersView characters={people} status="ready" onRetry={noop} />)
      await userEvent.click(screen.getByRole('button', { name: 'Ver a Bruno Gil' }))
      const card = screen.getByRole('dialog')
      await userEvent.click(card.querySelector('.ccard__name') as HTMLElement)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      await userEvent.click(card)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('closes when the dialog fires its native close event (Escape)', async () => {
      render(<CharactersView characters={people} status="ready" onRetry={noop} />)
      await userEvent.click(screen.getByRole('button', { name: 'Ver a Ana Ruiz' }))
      fireEvent(screen.getByRole('dialog'), new Event('close'))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    function pointer(el: Element, type: 'pointerDown' | 'pointerMove' | 'pointerUp', clientY: number) {
      const event = createEvent[type](el, { pointerId: 1 })
      Object.defineProperty(event, 'clientY', { value: clientY })
      fireEvent(el, event)
    }

    it('drags the sheet down to dismiss it, but only past 80px', async () => {
      Element.prototype.setPointerCapture = vi.fn()
      render(<CharactersView characters={people} status="ready" onRetry={noop} />)
      await userEvent.click(screen.getByRole('button', { name: 'Ver a Ana Ruiz' }))
      const dialog = screen.getByRole('dialog')
      const handle = dialog.querySelector('.ccard__handle') as Element

      pointer(handle, 'pointerMove', 500) // a move without a press is ignored
      expect(dialog).not.toHaveStyle({ transform: 'translateY(500px)' })

      pointer(handle, 'pointerDown', 100)
      pointer(handle, 'pointerMove', 150)
      expect(dialog.style.transform).toBe('translateY(50px)')
      pointer(handle, 'pointerUp', 150)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(dialog.style.transform).toBe('')

      pointer(handle, 'pointerDown', 100)
      pointer(handle, 'pointerMove', 300)
      pointer(handle, 'pointerUp', 300)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('never drags upward and ignores a release without a press', async () => {
      Element.prototype.setPointerCapture = vi.fn()
      render(<CharactersView characters={people} status="ready" onRetry={noop} />)
      await userEvent.click(screen.getByRole('button', { name: 'Ver a Ana Ruiz' }))
      const dialog = screen.getByRole('dialog')
      const handle = dialog.querySelector('.ccard__handle') as Element
      pointer(handle, 'pointerUp', 0)
      pointer(handle, 'pointerDown', 100)
      pointer(handle, 'pointerMove', 20)
      expect(dialog.style.transform).toBe('')
    })
  })
})
