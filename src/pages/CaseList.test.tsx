import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { previewCases, previewCatalogue } from '../preview/fixtures'
import { seatStore } from '../seat/seatStore'
import { server } from '../test/server'
import { apiError } from '../test/handlers'
import CaseList from './CaseList'

vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u' }),
}))

const api = (path: string) => `${config.apiBaseUrl}${path}`

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/lead']}>
        <Routes>
          <Route path="/lead" element={<CaseList />} />
          <Route path="/lead/:id" element={<Where />} />
          <Route path="/lead/catalogo" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CaseList', () => {
  beforeEach(() => localStorage.clear())

  it('shows a loading state, then the purchased cases with formatted dates', async () => {
    renderList()
    expect(screen.getByRole('heading', { name: 'Buscando en el archivo…' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Mis casos' })).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(previewCases.length)
    expect(within(items[0]).getByRole('heading', { name: previewCases[0].title })).toBeInTheDocument()
    expect(within(items[0]).getByText('Adquirido')).toBeInTheDocument()
    expect(within(items[0]).getByText('21 de noviembre de 2026')).toBeInTheDocument()
    expect(within(items[0]).getByRole('img', { name: `Portada de ${previewCases[0].title}` })).toBeInTheDocument()
  })

  it('numbers the folders and counts them in the header', async () => {
    renderList()
    await screen.findByRole('heading', { name: 'Mis casos' })
    const items = screen.getAllByRole('listitem')
    expect(within(items[0]).getByText('Caso Nº 001')).toBeInTheDocument()
    expect(within(items[1]).getByText('Caso Nº 002')).toBeInTheDocument()
    expect(screen.getByText('03')).toBeInTheDocument()
    expect(screen.getByText('Expedientes en el archivo')).toBeInTheDocument()
  })

  it('uses the singular counter label for a sole case', async () => {
    server.use(http.get(api('/v1/api/cases'), () => HttpResponse.json([previewCases[0]])))
    renderList()
    expect(await screen.findByText('Expediente en el archivo')).toBeInTheDocument()
    expect(screen.getByText('01')).toBeInTheDocument()
  })

  it('makes the open button the primary action only when there is a single case', async () => {
    renderList()
    await screen.findByRole('heading', { name: 'Mis casos' })
    expect(screen.getAllByRole('button', { name: /Abrir expediente/ })[0]).toHaveClass('btn--secondary')
  })

  it('uses the primary button for a sole case', async () => {
    server.use(http.get(api('/v1/api/cases'), () => HttpResponse.json([previewCases[0]])))
    renderList()
    expect(await screen.findByRole('button', { name: /Abrir expediente/ })).toHaveClass('btn--primary')
  })

  it('offers a retry when the list is slow to load', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      server.use(http.get(api('/v1/api/cases'), () => new Promise(() => undefined)))
      renderList()
      expect(screen.queryByRole('button', { name: 'Volver a intentarlo' })).not.toBeInTheDocument()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(8_100)
      })
      expect(screen.getByText('El archivero va lento hoy.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Volver a intentarlo' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the room when there are no cases and shows catalogue cases to pick from', async () => {
    server.use(http.get(api('/v1/api/cases'), () => HttpResponse.json([])))
    renderList()
    expect(await screen.findByRole('heading', { level: 1, name: 'Mis casos' })).toBeInTheDocument()
    expect(screen.getByText(/Archivo vacío/)).toBeInTheDocument()
    expect(screen.getByText('00')).toBeInTheDocument()
    const teaser = await screen.findByRole('region', { name: 'Casos sin resolver' })
    const folders = within(teaser).getAllByRole('heading', { level: 3 })
    expect(folders).toHaveLength(Math.min(3, previewCatalogue.length))
    expect(within(teaser).getByRole('link', { name: previewCatalogue[0].title })).toHaveAttribute(
      'href',
      `/lead/catalogo/${previewCatalogue[0].id}`,
    )
    expect(within(teaser).getByText(`${previewCatalogue.length} casos esperan en el catálogo.`)).toBeInTheDocument()
    await userEvent.click(within(teaser).getByRole('link', { name: 'Ver el catálogo' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/lead/catalogo')
  })

  it('puts the way to the catalogue in the empty slot when the catalogue has nothing to show', async () => {
    server.use(
      http.get(api('/v1/api/cases'), () => HttpResponse.json([])),
      http.get(api('/v1/api/catalogue/cases'), () => HttpResponse.json([])),
    )
    renderList()
    expect(await screen.findByRole('link', { name: 'Ver el catálogo' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Casos sin resolver' })).not.toBeInTheDocument()
  })

  it('links each case to its page in the catalogue by its catalogue case id', async () => {
    renderList()
    const link = await screen.findByRole('link', { name: `Ver ficha de ${previewCases[0].title}` })
    expect(link).toHaveAttribute('href', `/lead/catalogo/${previewCases[0].catalogueCaseId}`)
  })

  it('names both sections in the header, Mis casos as the current one', async () => {
    renderList()
    await screen.findByRole('heading', { name: 'Mis casos' })
    const nav = screen.getByRole('navigation', { name: 'Secciones' })
    expect(within(nav).getByRole('link', { name: 'Mis casos' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Catálogo' })).not.toHaveAttribute('aria-current')
  })

  it('maps an API error code to its message and retries', async () => {
    let calls = 0
    server.use(
      http.get(api('/v1/api/cases'), () => {
        calls += 1
        return calls === 1 ? apiError(403, 'FORBIDDEN') : HttpResponse.json(previewCases)
      }),
    )
    renderList()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('El archivo está precintado')
    expect(alert).toHaveTextContent('No tienes rango para esto.')
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByRole('heading', { name: 'Mis casos' })).toBeInTheDocument()
  })

  it('falls back to the generic message for an unknown error code', async () => {
    server.use(http.get(api('/v1/api/cases'), () => apiError(500, 'SOMETHING_NEW')))
    renderList()
    expect(await screen.findByRole('alert')).toHaveTextContent('El archivo está precintado')
  })

  it('replaces a broken cover with a placeholder', async () => {
    renderList()
    const img = await screen.findByRole('img', { name: `Portada de ${previewCases[1].title}` })
    img.dispatchEvent(new Event('error'))
    expect(await screen.findByText('Sin portada')).toBeInTheDocument()
    // The placeholder keeps the card's identity: it names the case.
    const card = screen.getAllByRole('listitem')[1]
    expect(within(card).getAllByText(previewCases[1].title)).toHaveLength(2)
  })

  it('shows the brand as plain text on the case list, not a link to itself', async () => {
    renderList()
    await screen.findByRole('heading', { name: 'Mis casos' })
    expect(screen.getByText('Kulprits')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Kulprits' })).not.toBeInTheDocument()
  })

  it('opens an investigation: registers the lead, saves the seat and goes to the desk', async () => {
    let created: unknown
    let auth: string | null = null
    server.use(
      http.post(api('/v1/api/investigations'), async ({ request }) => {
        created = await request.json()
        auth = request.headers.get('Authorization')
        return HttpResponse.json({
          id: 'inv-1',
          caseId: previewCases[1].id,
          userId: 'u1',
          displayCode: '12345678',
          status: 'ONGOING',
          startedAt: '2026-12-06T10:00:00Z',
          progress: { stage: 's1', hintsUsed: 0 },
        })
      }),
      http.post(api('/v1/api/investigations/inv-1/members/lead'), () =>
        HttpResponse.json({ id: 'm-lead', investigationId: 'inv-1', role: 'LEAD', registeredAt: '2026-12-06T10:00:00Z' }),
      ),
    )
    renderList()
    await userEvent.click(await screen.findByRole('button', { name: `Abrir expediente: ${previewCases[1].title}` }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/lead/inv-1'))
    expect(created).toEqual({ caseId: previewCases[1].id })
    expect(auth).toBe('Bearer access')
    expect(seatStore.get('inv-1', 'LEAD')).toEqual({ investigationId: 'inv-1', memberId: 'm-lead', role: 'LEAD' })
    expect(seatStore.displayCode('inv-1')).toBe('12345678')
  })

  it('disables every card while opening and labels the busy one', async () => {
    server.use(http.post(api('/v1/api/investigations'), () => new Promise(() => undefined)))
    renderList()
    await userEvent.click(await screen.findByRole('button', { name: `Abrir expediente: ${previewCases[0].title}` }))
    expect(await screen.findByRole('button', { name: `Abrir expediente: ${previewCases[0].title}` })).toHaveTextContent('Abriendo…')
    for (const b of screen.getAllByRole('button', { name: /Abrir expediente|Abriendo/ })) expect(b).toBeDisabled()
  })

  it('shows the mapped error and stays on the list when opening fails', async () => {
    server.use(http.post(api('/v1/api/investigations'), () => apiError(404, 'CASE_NOT_FOUND')))
    renderList()
    await userEvent.click(await screen.findByRole('button', { name: `Abrir expediente: ${previewCases[0].title}` }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Ese expediente se resiste')
    expect(alert).toHaveTextContent('Ese caso no está en tu archivo.')
    // The error sits on the card the Lead tapped, not above the list.
    expect(within(screen.getAllByRole('listitem')[0]).getByRole('alert')).toBe(alert)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.queryByTestId('where')).not.toBeInTheDocument()
    expect(seatStore.findByRole('LEAD')).toBeUndefined()
  })
})
