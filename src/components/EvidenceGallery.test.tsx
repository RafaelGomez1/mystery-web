import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EvidenceGallery } from './EvidenceGallery'

const searchEvidences = vi.fn()
vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return { ...mod, api: { ...mod.api, searchEvidences: (...a: unknown[]) => searchEvidences(...a) } }
})

const data = [
  { id: 'a', name: 'Registro', stageId: 's1', stageNumber: 1, documentUrl: 'https://x/a.png' },
  { id: 'b', name: 'Billete', stageId: 's2', stageNumber: 2, documentUrl: 'https://x/b.png' },
]

function setup() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <EvidenceGallery investigationId="inv" role="LEAD" currentStage={2} />
    </QueryClientProvider>,
  )
}

describe('EvidenceGallery', () => {
  beforeEach(() => searchEvidences.mockReset().mockResolvedValue(data))

  it('shows every stage at once, current first, each under its heading', async () => {
    setup()
    expect(await screen.findByRole('button', { name: 'Billete' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registro' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /etapas anteriores/i })).not.toBeInTheDocument()
    const headings = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(headings).toEqual(['Etapa 2 (actual)', 'Etapa 1'])
  })

  it('keeps a heading for a current stage with no evidence', async () => {
    searchEvidences.mockResolvedValue([data[0]])
    setup()
    expect(await screen.findByRole('heading', { name: 'Etapa 2 (actual)' })).toBeInTheDocument()
    expect(screen.getByText(/sin pruebas nuevas/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registro' })).toBeInTheDocument()
  })

  it('closes the viewer when the backdrop is clicked, not when the content is', async () => {
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Billete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Billete' })
    dialog.getBoundingClientRect = () => ({ left: 10, right: 110, top: 10, bottom: 110 }) as DOMRect
    fireEvent.click(screen.getByAltText('Billete'))
    expect(screen.getByRole('dialog', { name: 'Billete' })).toBeInTheDocument()
    fireEvent.click(dialog, { clientX: 5, clientY: 5 })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Billete' })).not.toBeInTheDocument())
  })

  it('opens a viewer with the full document', async () => {
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Billete' }))
    expect(await screen.findByRole('dialog', { name: 'Billete' })).toBeInTheDocument()
    expect(screen.getByAltText('Billete')).toHaveAttribute('src', 'https://x/b.png')
  })

  it('refetches once when a signed URL fails, then shows a placeholder', async () => {
    setup()
    await screen.findByRole('button', { name: 'Billete' })
    const img = document.querySelector('.evidence__thumb img') as HTMLImageElement
    fireEvent.error(img)
    await waitFor(() => expect(searchEvidences).toHaveBeenCalledTimes(2))
    fireEvent.error(document.querySelector('.evidence__thumb img') as HTMLImageElement)
    expect(await screen.findByText(/no se puede mostrar/i)).toBeInTheDocument()
    expect(searchEvidences).toHaveBeenCalledTimes(2)
  })
})

describe('EvidenceGallery files variant (Lead desk)', () => {
  const files = [
    { id: 'c', name: 'Plano', stageId: 's3', stageNumber: 3, documentUrl: 'https://x/c.png' },
    { id: 'a', name: 'Registro', stageId: 's1', stageNumber: 1, documentUrl: 'https://x/a.png' },
    { id: 'b', name: 'Billete', stageId: 's2', stageNumber: 2, documentUrl: 'https://x/b.png' },
    { id: 'a2', name: 'Ticket', stageId: 's1', stageNumber: 1, documentUrl: 'https://x/a2.png' },
  ]
  const renderFiles = (currentStage: number) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EvidenceGallery investigationId="inv" role="LEAD" currentStage={currentStage} variant="files" />
      </QueryClientProvider>,
    )
  beforeEach(() => searchEvidences.mockReset().mockResolvedValue(files))

  it('numbers documents across the whole case and groups them in stage strips, newest first', async () => {
    renderFiles(3)
    expect(await screen.findByRole('button', { name: 'Doc 01 Registro' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Doc 02 Ticket' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Doc 03 Billete' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Doc 04 Plano' })).toBeInTheDocument()
    const strips = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(strips).toEqual(['Etapa 03 · actual', 'Etapa 02', 'Etapa 01'])
    expect(screen.getByText('2 documentos')).toBeInTheDocument()
    expect(screen.getAllByText('1 documento')).toHaveLength(2)
    expect(screen.queryByRole('heading', { name: 'Pruebas' })).not.toBeInTheDocument()
  })

  it('shows a dashed slot for a current stage with no documents', async () => {
    renderFiles(4)
    expect((await screen.findByRole('heading', { name: /Etapa 04/ })).textContent).toBe('Etapa 04 · actual')
    expect(screen.getByText('0 documentos')).toBeInTheDocument()
    expect(screen.getByText('Esta etapa no tiene pruebas nuevas.')).toBeInTheDocument()
  })

  it('keeps the card and its number when an image cannot be shown, and opens the viewer', async () => {
    searchEvidences.mockResolvedValue([files[1]])
    renderFiles(1)
    const card = await screen.findByRole('button', { name: 'Doc 01 Registro' })
    const img = card.querySelector('img') as HTMLImageElement
    fireEvent.error(img)
    await waitFor(() => expect(searchEvidences).toHaveBeenCalledTimes(2))
    fireEvent.error((await screen.findByRole('button', { name: 'Doc 01 Registro' })).querySelector('img') as HTMLImageElement)
    expect(await screen.findByText('No se puede mostrar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Registro/ }))
    expect(await screen.findByRole('dialog', { name: 'Registro' })).toBeInTheDocument()
  })
})
