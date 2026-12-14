import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { previewCases, previewCatalogue, previewCatalogueDetails } from '../preview/fixtures'
import { server } from '../test/server'
import { apiError } from '../test/handlers'
import CatalogueCase from './CatalogueCase'

vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u' }),
}))

const api = (path: string) => `${config.apiBaseUrl}${path}`

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderCase(catalogueCaseId: string, seed?: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  seed?.(client)
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/lead/catalogo/${catalogueCaseId}`]}>
        <Routes>
          <Route path="/lead/catalogo/:catalogueCaseId" element={<CatalogueCase />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const port = previewCatalogueDetails.find((c) => c.caseReference === 'NBLA0451')!
const train = previewCatalogueDetails.find((c) => c.caseReference === 'c1')!

describe('CatalogueCase', () => {
  beforeEach(() => {
    localStorage.clear()
    // jsdom does not implement scrolling; the page resets to the top on open.
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
    // jsdom has no native <dialog>: open/close toggle the attribute.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    }
  })

  it('shows the title, genre, facts, synopsis, cover and price from the case endpoint', async () => {
    const asked = vi.fn()
    server.use(
      http.get(api('/v1/api/catalogue/cases/:id'), ({ params }) => {
        asked(params.id)
        return HttpResponse.json(port)
      }),
    )
    renderCase(port.id)
    expect(await screen.findByRole('heading', { level: 1, name: port.title })).toBeInTheDocument()
    expect(asked).toHaveBeenCalledWith(port.id)
    expect(screen.getAllByText('Asesinato').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('img', { name: `Portada de ${port.title}` })[0]).toHaveAttribute('src', port.coverUrl)
    const label = screen.getByText('Jugadores').closest('dl')!
    expect(within(label).getByText('Jugadores')).toBeInTheDocument()
    expect(within(label).getByText('4–6')).toBeInTheDocument()
    expect(within(label).getByText('~2 h 30')).toBeInTheDocument()
    expect(within(label).getByText('Difícil')).toBeInTheDocument()
    expect(within(label).getByText('Difícil').closest('div')).toHaveAttribute('data-level', '3')
    expect(label.querySelector('[data-fact="difficulty"] .fact-meter')).not.toBeNull()
    expect(within(label).getByText('NBLA0451')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Sinopsis' })).toHaveTextContent('Vigo, noviembre de 1954.')
    // The price shows on the page and in the (closed) purchase dialog.
    expect(screen.getAllByText(/16,99/).length).toBeGreaterThan(0)
    for (const link of screen.getAllByRole('link', { name: 'Catálogo' })) expect(link).toHaveAttribute('href', '/lead/catalogo')
  })

  it('has no tab bar: the back link is the way out', async () => {
    renderCase(port.id)
    await screen.findByRole('heading', { level: 1, name: port.title })
    expect(document.querySelector('.app-header--no-bar')).not.toBeNull()
  })

  it('reveals the rest of a long synopsis', async () => {
    renderCase(port.id)
    await userEvent.click(await screen.findByRole('button', { name: 'Leer más' }))
    expect(screen.queryByRole('button', { name: 'Leer más' })).not.toBeInTheDocument()
  })

  it('buys after confirming, then offers to open the case', async () => {
    let body: unknown
    let path: unknown
    let owned = false
    server.use(
      http.post(api('/v1/api/catalogue/cases/:id/purchase'), async ({ request, params }) => {
        path = params.id
        body = await request.text()
        owned = true
        return HttpResponse.json({ id: 'case-new' }, { status: 201 })
      }),
      http.get(api('/v1/api/cases'), () =>
        HttpResponse.json(
          owned
            ? [{ id: 'case-new', caseReference: 'NBLA0451', catalogueCaseId: port.id, title: port.title, genre: port.genre, durationMinutes: port.durationMinutes, purchasedAt: '2026-12-11T10:00:00Z', coverUrl: '' }, ...previewCases]
            : previewCases,
        ),
      ),
    )
    renderCase(port.id)
    await userEvent.click(await screen.findByRole('button', { name: 'Comprar' }))
    const dialog = screen.getByRole('dialog', { name: '¿Comprar este caso?' })
    expect(within(dialog).getByText(port.title)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: /Comprar por 16,99/ }))
    expect(await screen.findByRole('button', { name: 'Abrir expediente' })).toBeInTheDocument()
    expect(path).toBe(port.id)
    expect(body).toBe('')
    expect(screen.getByRole('status')).toHaveTextContent('Archivado. Es tuyo.')
    expect(screen.getByText('Archivado')).toBeInTheDocument()
    expect(screen.getByText('Comprado el 11 de diciembre de 2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Comprar' })).not.toBeInTheDocument()
  })

  it('keeps the dialog busy while buying', async () => {
    server.use(http.post(api('/v1/api/catalogue/cases/:id/purchase'), () => new Promise(() => undefined)))
    renderCase(port.id)
    await userEvent.click(await screen.findByRole('button', { name: 'Comprar' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: /Comprar por/ }))
    expect(within(dialog).getByRole('button', { name: 'Comprando…' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  })

  it('cancels without buying', async () => {
    const buy = vi.fn()
    server.use(http.post(api('/v1/api/catalogue/cases/:id/purchase'), () => (buy(), HttpResponse.json({ id: 'x' }))))
    renderCase(port.id)
    await userEvent.click(await screen.findByRole('button', { name: 'Comprar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('dialog', { hidden: true })).not.toHaveAttribute('open')
    expect(buy).not.toHaveBeenCalled()
  })

  it('explains a failed purchase', async () => {
    server.use(http.post(api('/v1/api/catalogue/cases/:id/purchase'), () => apiError(404, 'CATALOGUE_CASE_NOT_FOUND')))
    renderCase(port.id)
    await userEvent.click(await screen.findByRole('button', { name: 'Comprar' }))
    await userEvent.click(screen.getByRole('button', { name: /Comprar por/ }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('La compra no se ha hecho')
    expect(alert).toHaveTextContent('Este caso ya no está a la venta.')
    expect(screen.getByRole('button', { name: 'Comprar' })).toBeInTheDocument()
  })

  it('opens an owned case from its page', async () => {
    server.use(
      http.post(api('/v1/api/investigations'), () =>
        HttpResponse.json({ id: 'inv-9', caseId: previewCases[0].id, userId: 'u1', displayCode: '11112222', status: 'ONGOING', startedAt: '2026-12-11T10:00:00Z' }),
      ),
      http.post(api('/v1/api/investigations/inv-9/members/lead'), () =>
        HttpResponse.json({ id: 'm1', investigationId: 'inv-9', role: 'LEAD', registeredAt: '2026-12-11T10:00:00Z' }),
      ),
    )
    renderCase(train.id)
    expect(await screen.findByText('En tu archivo')).toBeInTheDocument()
    expect(screen.getByText('Comprado el 21 de noviembre de 2026')).toBeInTheDocument()
    expect(screen.queryByText('Archivado')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir expediente' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/lead/inv-9'))
  })

  it('reports a case that fails to open', async () => {
    server.use(http.post(api('/v1/api/investigations'), () => apiError(404, 'CASE_NOT_FOUND')))
    renderCase(train.id)
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir expediente' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ese expediente se resiste')
  })

  it('paints the catalogue entry while the case loads, then the full sheet', async () => {
    let answer: (() => void) | undefined
    server.use(
      http.get(
        api('/v1/api/catalogue/cases/:id'),
        () => new Promise<Response>((resolve) => (answer = () => resolve(HttpResponse.json(port)))),
      ),
    )
    renderCase(port.id, (client) => client.setQueryData(['catalogue'], previewCatalogue))
    expect(await screen.findByRole('heading', { level: 1, name: port.title })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Sinopsis' })).not.toBeInTheDocument()
    await waitFor(() => expect(answer).toBeDefined())
    act(() => answer!())
    expect(await screen.findByRole('region', { name: 'Sinopsis' })).toHaveTextContent('Vigo, noviembre de 1954.')
  })

  it('keeps the list cover while the detail signs the same image again, and takes a different image', async () => {
    let answer: ((url: string) => void) | undefined
    server.use(
      http.get(
        api('/v1/api/catalogue/cases/:id'),
        () => new Promise<Response>((resolve) => (answer = (coverUrl) => resolve(HttpResponse.json({ ...port, coverUrl })))),
      ),
    )
    const listed = previewCatalogue.map((c) => (c.id === port.id ? { ...c, coverUrl: 'https://media.test/covers/NBLA0451.png?sig=old' } : c))
    const { unmount } = renderCase(port.id, (client) => client.setQueryData(['catalogue'], listed))
    const cover = () => screen.getAllByRole('img', { name: `Portada de ${port.title}` })[0]
    expect(await screen.findByRole('heading', { level: 1, name: port.title })).toBeInTheDocument()
    await waitFor(() => expect(answer).toBeDefined())
    act(() => answer!('https://media.test/covers/NBLA0451.png?sig=new'))
    expect(await screen.findByRole('region', { name: 'Sinopsis' })).toBeInTheDocument()
    expect(cover()).toHaveAttribute('src', 'https://media.test/covers/NBLA0451.png?sig=old')
    unmount()

    answer = undefined
    renderCase(port.id, (client) => client.setQueryData(['catalogue'], listed))
    await waitFor(() => expect(answer).toBeDefined())
    act(() => answer!('https://media.test/covers/NBLA0451-v2.png?sig=new'))
    await waitFor(() => expect(cover()).toHaveAttribute('src', 'https://media.test/covers/NBLA0451-v2.png?sig=new'))
  })

  it('still opens an owned copy whose case left the catalogue', async () => {
    const retired = previewCases[2]
    renderCase(retired.catalogueCaseId)
    expect(await screen.findByRole('heading', { level: 1, name: retired.title })).toBeInTheDocument()
    expect(screen.getByText('En tu archivo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir expediente' })).toBeInTheDocument()
    expect(screen.getAllByText('Robo').length).toBeGreaterThan(0)
    expect(screen.queryByText(/€/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Comprar' })).not.toBeInTheDocument()
  })

  it('says when a case is not live any more', async () => {
    renderCase('a1000000-0000-4000-8000-0000000000ff')
    expect(await screen.findByRole('heading', { name: 'Caso retirado' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Volver al catálogo' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/lead/catalogo')
  })

  it('treats an id that is not a UUID as a case that is not there, without retrying', async () => {
    const asked = vi.fn()
    server.use(http.get(api('/v1/api/catalogue/cases/:id'), () => (asked(), apiError(400, 'INVALID_CATALOGUE_CASE_ID'))))
    renderCase('NBLA0451')
    expect(await screen.findByRole('heading', { name: 'Caso retirado' })).toBeInTheDocument()
    expect(asked).toHaveBeenCalledTimes(1)
  })

  it('shows the error when the case cannot be read, and retries', async () => {
    let calls = 0
    server.use(
      http.get(api('/v1/api/catalogue/cases/:id'), () => {
        calls += 1
        // The page retries a server error once by itself before it shows the error.
        return calls <= 2 ? apiError(500, 'INTERNAL_SERVER_ERROR') : HttpResponse.json(port)
      }),
    )
    renderCase(port.id)
    expect(await screen.findByRole('alert', {}, { timeout: 3_000 })).toHaveTextContent('El catálogo no aparece')
    expect(calls).toBe(2)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByRole('heading', { level: 1, name: port.title })).toBeInTheDocument()
  })

  it('offers a retry when the case is slow to load', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      server.use(http.get(api('/v1/api/catalogue/cases/:id'), () => new Promise(() => undefined)))
      renderCase(port.id)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(8_100)
      })
      expect(screen.getByRole('button', { name: 'Volver a intentarlo' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
