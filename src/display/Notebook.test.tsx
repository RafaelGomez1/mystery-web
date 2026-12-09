import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Notebook } from './Notebook'

const many = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, text: `Párrafo número ${i} con bastante texto para ocupar varias líneas de la página.` }))

describe('Notebook', () => {
  it('says so while loading and when there are no notes', () => {
    const { rerender } = render(<Notebook notes={[]} phases={{}} status="loading" reduced={false} />)
    expect(screen.getByText('Colgando el corcho…')).toBeInTheDocument()
    rerender(<Notebook notes={[]} phases={{}} status="ready" reduced={false} />)
    expect(screen.getByText('Todavía no hay notas generales.')).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('writes each note as its own paragraph', () => {
    render(<Notebook notes={many.slice(0, 2)} phases={{}} status="ready" reduced={false} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('turns pages by hand when the notes do not fit one page', async () => {
    render(<Notebook notes={many} phases={{}} status="ready" reduced={false} />)
    const next = screen.getByRole('button', { name: 'Página siguiente' })
    const prev = screen.getByRole('button', { name: 'Página anterior' })
    expect(prev).toBeDisabled()
    expect(screen.getByText(/Página 1 de \d+/)).toBeInTheDocument()
    const first = screen.getAllByRole('listitem')[0].textContent
    await userEvent.click(next)
    expect(screen.getByText(/Página 2 de \d+/)).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')[0].textContent).not.toBe(first)
    await userEvent.click(prev)
    expect(screen.getByText(/Página 1 de \d+/)).toBeInTheDocument()
  })

  it('follows the pen to the page of the note being written', () => {
    const last = many.at(-1)!
    render(<Notebook notes={many} phases={{ [last.id]: { kind: 'add', ms: 2000, typeMs: 1000, eraseMs: 0 } }} status="ready" reduced={false} />)
    expect(screen.queryByText(/Página 1 de/)).not.toBeInTheDocument()
    expect(screen.getByText(/Página \d+ de \d+/).textContent).toMatch(/Página (\d+) de \1/)
  })
})
