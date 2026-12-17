import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Column } from './displayModel'
import { Desk } from './Desk'
import { PACE } from './noteStage'
import { sound } from './sound'

const columns = (extra: Partial<Column>[] = []): Column[] => [
  { id: 'c1', name: 'Elvira', imageUrl: 'e.png', notes: [{ id: 'n1', text: 'Su billete se validó a las 2:58.' }] },
  { id: 'c2', name: 'Ramón', notes: [] },
  ...extra.map((e, i) => ({ id: `x${i}`, name: `Extra ${i}`, notes: [], ...e })),
]
const general = [{ id: 'g1', text: 'La llamada fue a las 3:12.' }]

type P = Parameters<typeof Desk>[0]
const props = (over: Partial<P> = {}): P => ({ columns: columns(), general, compact: false, status: 'ready', liveSignal: 0, onRetry: () => {}, ...over })

let restore: () => void
function motion(reduced: boolean) {
  const original = window.matchMedia
  window.matchMedia = ((q: string) => ({ ...original(q), matches: /reduced-motion/.test(q) ? reduced : original(q).matches })) as typeof window.matchMedia
  restore = () => void (window.matchMedia = original)
}
beforeEach(() => {
  motion(false)
  sound.reset()
})
afterEach(() => {
  restore()
  vi.useRealTimers()
})

describe('Desk', () => {
  it('pins every character, with a post-it for each note and the general notes in the notebook', () => {
    render(<Desk {...props()} />)
    expect(screen.getByRole('button', { name: 'Ver las notas de Elvira' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver las notas de Ramón' })).toBeInTheDocument()
    const notes = screen.getByRole('list', { name: 'Notas de Elvira' })
    expect(within(notes).getByText('Su billete se validó a las 2:58.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Notas de Ramón' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Cuaderno' })).toHaveTextContent('La llamada fue a las 3:12.')
    expect(screen.getByRole('img', { name: 'Papelera' })).toBeInTheDocument()
  })

  it('says a photo is missing instead of showing a broken image', () => {
    render(<Desk {...props()} />)
    const photo = document.querySelector('img.dk-photo') as HTMLImageElement
    fireEvent.error(photo)
    expect(document.querySelectorAll('.dk-photo--missing').length).toBeGreaterThanOrEqual(2)
  })

  it('reports loading, an error with a retry, and an empty board', async () => {
    const onRetry = vi.fn()
    const { rerender } = render(<Desk {...props({ status: 'loading' })} />)
    expect(screen.getAllByText('Colgando el corcho…').length).toBeGreaterThan(0)
    rerender(<Desk {...props({ status: 'error', onRetry })} />)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a colgar el corcho' }))
    expect(onRetry).toHaveBeenCalled()
    rerender(<Desk {...props({ columns: [], general: [] })} />)
    expect(screen.getByText('El corcho está vacío')).toBeInTheDocument()
    expect(screen.getByText('Sin novedad.')).toBeInTheDocument()
  })

  it('moves one ring to the focused character, and the polaroid itself stays as it is', async () => {
    render(<Desk {...props()} />)
    const ring = document.querySelector<HTMLElement>('.dk-ring')!
    expect(ring).not.toHaveClass('is-on')
    const [first, second] = ['Elvira', 'Ramón'].map((name) => screen.getByRole('button', { name: `Ver las notas de ${name}` }))
    const before = second.getAttribute('style')
    // Focus with the keyboard, as a remote does.
    await userEvent.tab()
    act(() => first.focus())
    expect(ring).toHaveClass('is-on')
    const at = ring.style.transform
    expect(at).toContain(`translate(${first.style.left}, ${first.style.top})`)
    act(() => second.focus())
    expect(ring.style.transform).toContain(`translate(${second.style.left}, ${second.style.top})`)
    expect(ring.style.transform).not.toBe(at)
    expect(ring.style.width).toBe(second.style.width)
    expect(second.getAttribute('style')).toBe(before)
    act(() => second.blur())
    expect(ring).not.toHaveClass('is-on')
  })

  it('marks the compact layout', () => {
    const { container } = render(<Desk {...props({ compact: true })} />)
    expect(container.firstElementChild).toHaveClass('dk-desk--compact')
  })

  it('opens a character at full size and comes back with Escape or the button', async () => {
    render(<Desk {...props()} />)
    const photo = screen.getByRole('button', { name: 'Ver las notas de Elvira' })
    await userEvent.click(photo)
    const dialog = screen.getByRole('dialog', { name: 'Notas de Elvira' })
    expect(within(dialog).getByText('Su billete se validó a las 2:58.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Volver al corcho' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(photo).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Ramón' }))
    expect(screen.getByText('Ni una nota')).toBeInTheDocument()
    expect(screen.getByText('Lo que el inspector apunte sobre Ramón se colgará aquí.')).toBeInTheDocument()
    // The arrow says enough: no tooltip, the name is still there for a screen reader.
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Volver al corcho' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('reads through a long list with Up and Down, keeping focus on the way back', async () => {
    render(<Desk {...props()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Elvira' }))
    const list = document.querySelector('.dk-focus__notes') as HTMLElement
    Object.defineProperty(list, 'clientHeight', { value: 100 })
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(list.scrollTop).toBe(120)
    await userEvent.keyboard('{ArrowUp}')
    expect(list.scrollTop).toBe(60)
    expect(screen.getByRole('button', { name: 'Volver al corcho' })).toHaveFocus()
  })

  it('promises no more notes once the case is finished', async () => {
    render(<Desk {...props({ finished: true })} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Ramón' }))
    expect(screen.getByText('Ni una nota')).toBeInTheDocument()
    expect(screen.queryByText(/se colgará aquí/)).not.toBeInTheDocument()
  })

  it('tells the wall when a character is open, so the notebook and phone step aside, and when it closes or unmounts', async () => {
    const onFocusChange = vi.fn()
    const { unmount } = render(<Desk {...props({ onFocusChange })} />)
    expect(onFocusChange).toHaveBeenLastCalledWith(false)
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Elvira' }))
    expect(onFocusChange).toHaveBeenLastCalledWith(true)
    await userEvent.keyboard('{Escape}')
    expect(onFocusChange).toHaveBeenLastCalledWith(false)
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Elvira' }))
    unmount()
    expect(onFocusChange).toHaveBeenLastCalledWith(false)
  })

  describe('post-it fit', () => {
    const withNote = (text: string) => columns().map((c) => (c.id === 'c2' ? { ...c, notes: [{ id: 'n2', text }] } : c))
    afterEach(() => vi.restoreAllMocks())

    it('shrinks the type until no word is wider than a line, never below 12px, and keeps words whole', () => {
      // jsdom has no layout: a line holds 70 units and the text is as wide as its font size says.
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('dk-note__text') ? parseFloat(this.style.fontSize) * 100 : 0
      })
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('dk-note__text') ? 70 : 0
      })
      render(<Desk {...props({ columns: withNote('Anticonstitucionalmente') })} />)
      const text = document.querySelector('.dk-note__text') as HTMLElement
      expect(parseFloat(text.style.fontSize)).toBe(0.75)
      // Still too wide at the floor: only now may the word break, and the break rule is restored to the CSS one.
      expect(text.style.overflowWrap).toBe('')
    })

    it('leaves a note that fits at its own size', () => {
      render(<Desk {...props({ columns: withNote('Tenía una llave.') })} />)
      expect(parseFloat((document.querySelector('.dk-note__text') as HTMLElement).style.fontSize)).toBe(1.15)
    })
  })

  describe('live changes', () => {
    const grown = (text: string) => columns().map((c) => (c.id === 'c2' ? { ...c, notes: [{ id: 'n2', text }] } : c))

    it('writes a new note onto its post-it, announces it once and settles', async () => {
      vi.useFakeTimers()
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      rerender(<Desk {...props({ liveSignal: 1, columns: grown('Tenía una llave.') })} />)
      const postit = screen.getByText('Tenía una llave.', { selector: '.sr-only' })
      expect(postit.closest('.dk-note')).toHaveClass('is-add')
      expect(screen.getByRole('status')).toHaveTextContent('Nota nueva de Ramón: Tenía una llave.')
      // Letter by letter, still to be uncovered by the marker; no pin on a post-it.
      const ink = document.querySelector('.dk-note.is-add .dk-ink--unwritten') as HTMLElement
      expect(ink).toHaveAttribute('aria-hidden', 'true')
      expect(ink.querySelectorAll('.dk-ch')).toHaveLength('Tenía una llave.'.replace(/ /g, '').length)
      expect(document.querySelector('.dk-note .dk-pin')).toBeNull()
      // The pad it is written on, on the board's fx layer.
      expect(document.querySelector('.dk-fx .dk-pad')).not.toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(3400))
      expect(document.querySelector('.dk-note.is-add')).toBeNull()
      expect(document.querySelector('.dk-pad')).toBeNull()
      expect(screen.getByText('Tenía una llave.')).toBeInTheDocument()
    })

    it('writes a general note into the notebook in pencil', async () => {
      vi.useFakeTimers()
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      rerender(<Desk {...props({ liveSignal: 1, general: [...general, { id: 'g2', text: 'Otra cosa.' }] })} />)
      expect(document.querySelector('.dk-para.is-add .dk-ink--unwritten')).not.toBeNull()
      expect(screen.getByRole('status')).toHaveTextContent('Nota nueva de Cuaderno: Otra cosa.')
      await act(() => vi.advanceTimersByTimeAsync(3000))
      expect(document.querySelector('.dk-para.is-add')).toBeNull()
      expect(screen.getByText('Otra cosa.')).toBeInTheDocument()
    })

    it('scribbles over an edited post-it before writing the new words', async () => {
      vi.useFakeTimers()
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      const edited = columns().map((c) => (c.id === 'c1' ? { ...c, notes: [{ id: 'n1', text: 'Se validó a las 3:58.' }] } : c))
      rerender(<Desk {...props({ liveSignal: 1, columns: edited })} />)
      const note = document.querySelector('.dk-note.is-edit') as HTMLElement
      expect(note.querySelector('.dk-ink--struck')).toHaveTextContent('Su billete se validó a las 2:58.')
      expect(screen.getByRole('status')).toHaveTextContent('Nota cambiada de Elvira')
      await act(() => vi.advanceTimersByTimeAsync(1200))
      expect(note.querySelector('.dk-ink--struck')).toBeNull()
      expect(note.querySelector('.dk-ink--unwritten')).toHaveTextContent('Se validó a las 3:58.')
      await act(() => vi.advanceTimersByTimeAsync(2000))
      expect(document.querySelector('.dk-note.is-edit')).toBeNull()
      expect(screen.getByText('Se validó a las 3:58.')).toBeInTheDocument()
    })

    it('keeps a removed note on the board until it has been thrown away', async () => {
      vi.useFakeTimers()
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      const removed = columns().map((c) => (c.id === 'c1' ? { ...c, notes: [] } : c))
      rerender(<Desk {...props({ liveSignal: 1, columns: removed })} />)
      expect(document.querySelector('.dk-note.is-remove .dk-ink--letters')).not.toBeNull()
      expect(screen.getByRole('status')).toHaveTextContent('Nota quitada de Elvira')
      await act(() => vi.advanceTimersByTimeAsync(2500))
      expect(screen.queryByText('Su billete se validó a las 2:58.')).not.toBeInTheDocument()
      expect(screen.queryByRole('list', { name: 'Notas de Elvira' })).not.toBeInTheDocument()
    })

    it('rubs out an edited general note and writes it again over the ghost of the old words', async () => {
      vi.useFakeTimers()
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      rerender(<Desk {...props({ liveSignal: 1, general: [{ id: 'g1', text: 'Fue a las 3:20.' }] })} />)
      expect(document.querySelector('.dk-para.is-edit .dk-ink--letters')).toHaveTextContent('La llamada fue a las 3:12.')
      await act(() => vi.advanceTimersByTimeAsync(1600))
      expect(document.querySelector('.dk-para__ghost')).toHaveTextContent('La llamada fue a las 3:12.')
      expect(document.querySelector('.dk-para.is-edit .dk-ink--unwritten')).toHaveTextContent('Fue a las 3:20.')
      await act(() => vi.advanceTimersByTimeAsync(1500))
      expect(document.querySelector('.dk-para__ghost')).toBeNull()
      expect(screen.getByText('Fue a las 3:20.')).toBeInTheDocument()
    })

    it('rubs out a removed general note, then the gap closes', async () => {
      vi.useFakeTimers()
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      rerender(<Desk {...props({ liveSignal: 1, general: [] })} />)
      expect(document.querySelector('.dk-para.is-remove')).not.toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(PACE * 1600))
      expect(document.querySelector('.dk-para.is-collapsing')).not.toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(PACE * 600))
      expect(screen.queryByText('La llamada fue a las 3:12.')).not.toBeInTheDocument()
    })

    it('voices each animation: pen and paper for a new note, crumple and toss for a thrown one', async () => {
      vi.useFakeTimers()
      const played: string[] = []
      const spy = vi.spyOn(sound, 'play').mockImplementation((cue) => void played.push(cue))
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      rerender(<Desk {...props({ liveSignal: 1, columns: grown('Hola.') })} />)
      await act(() => vi.advanceTimersByTimeAsync(2700))
      expect(played).toEqual(['marker', 'paper'])
      played.length = 0
      const edited = grown('Hola.').map((c) => (c.id === 'c2' ? { ...c, notes: [{ id: 'n2', text: 'Adiós.' }] } : c))
      rerender(<Desk {...props({ liveSignal: 2, columns: edited })} />)
      await act(() => vi.advanceTimersByTimeAsync(2500))
      expect(played).toEqual(['marker', 'marker'])
      played.length = 0
      rerender(<Desk {...props({ liveSignal: 3, columns: columns() })} />)
      await act(() => vi.advanceTimersByTimeAsync(2500))
      expect(played).toEqual(['paper', 'crumple', 'toss'])
      played.length = 0
      rerender(<Desk {...props({ liveSignal: 4, general: [] })} />)
      await act(() => vi.advanceTimersByTimeAsync(2500))
      expect(played).toEqual(['rub'])
      spy.mockRestore()
    })

    it('falls silent when the desk goes away mid-animation', async () => {
      vi.useFakeTimers()
      const played: string[] = []
      const spy = vi.spyOn(sound, 'play').mockImplementation((cue) => void played.push(cue))
      const { rerender, unmount } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      rerender(<Desk {...props({ liveSignal: 1, columns: grown('Hola.') })} />)
      unmount()
      await act(() => vi.advanceTimersByTimeAsync(3000))
      expect(played).toEqual([])
      spy.mockRestore()
    })

    it('does not animate a read that no live event announced', () => {
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ columns: grown('Sin aviso.') })} />)
      expect(document.querySelector('.dk-note.is-add')).toBeNull()
      expect(screen.getByText('Sin aviso.')).toBeInTheDocument()
    })

    it('under reduced motion the words just appear', () => {
      restore()
      motion(true)
      vi.useFakeTimers()
      const { rerender } = render(<Desk {...props()} />)
      rerender(<Desk {...props({ liveSignal: 1 })} />)
      rerender(<Desk {...props({ liveSignal: 1, columns: grown('Sin tinta.') })} />)
      expect(screen.getByText('Sin tinta.')).toBeInTheDocument()
      act(() => void vi.advanceTimersByTime(400))
      expect(document.querySelector('.dk-note.is-add')).toBeNull()
    })
  })
})
