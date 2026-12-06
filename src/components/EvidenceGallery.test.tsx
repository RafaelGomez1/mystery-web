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
      <EvidenceGallery investigationId="inv" currentStage={2} />
    </QueryClientProvider>,
  )
}

describe('EvidenceGallery', () => {
  beforeEach(() => searchEvidences.mockReset().mockResolvedValue(data))

  it('shows the current stage first and earlier stages on demand, grouped', async () => {
    setup()
    expect(await screen.findByRole('button', { name: 'Billete' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registro' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /pruebas de etapas anteriores/i }))
    expect(screen.getByRole('heading', { name: 'Etapa 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registro' })).toBeInTheDocument()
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
