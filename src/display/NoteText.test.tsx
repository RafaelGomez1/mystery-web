import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DROP_MS, NoteText } from './NoteText'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('NoteText', () => {
  it('is just the text at rest, and under reduced motion', () => {
    const { rerender, container } = render(<NoteText text="Hola" reduced={false} />)
    expect(container).toHaveTextContent('Hola')
    rerender(<NoteText text="Hola" reduced phase={{ kind: 'add', ms: 350, typeMs: 100 }} />)
    expect(container).toHaveTextContent('Hola')
  })

  it('writes a new note letter by letter after the post-it lands, hiding the typing from screen readers', () => {
    const { container } = render(<NoteText text="Una frase larga de prueba" reduced={false} phase={{ kind: 'add', ms: 2000, typeMs: 1000 }} />)
    expect(container.querySelector('.dk-unwritten')?.textContent).toBe('Una frase larga de prueba')
    expect(screen.getByText('Una frase larga de prueba', { selector: '.sr-only' })).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(DROP_MS + 400))
    const rest = container.querySelector('.dk-unwritten')?.textContent ?? ''
    expect(rest.length).toBeGreaterThan(0)
    expect(rest.length).toBeLessThan('Una frase larga de prueba'.length)
    act(() => void vi.advanceTimersByTime(1500))
    expect(container.querySelector('.dk-unwritten')).toBeNull()
    expect(container).toHaveTextContent('Una frase larga de prueba')
  })

  it('crosses out the old words, then writes the new ones', () => {
    const { container } = render(<NoteText text="Nuevo texto" reduced={false} phase={{ kind: 'edit', oldText: 'Viejo texto', ms: 2400, typeMs: 1000 }} />)
    expect(container.querySelector('.dk-scratched')).toHaveTextContent('Viejo texto')
    act(() => void vi.advanceTimersByTime(2400 * 0.4 + 200))
    expect(container.querySelector('.dk-scratched')).toBeNull()
    act(() => void vi.advanceTimersByTime(2000))
    expect(container).toHaveTextContent('Nuevo texto')
    expect(container.querySelector('.dk-unwritten')).toBeNull()
  })

  it('shows the text untouched while it is being thrown away', () => {
    const { container } = render(<NoteText text="Adiós" reduced={false} phase={{ kind: 'remove', ms: 1500, typeMs: 0 }} />)
    expect(container).toHaveTextContent('Adiós')
  })
})
