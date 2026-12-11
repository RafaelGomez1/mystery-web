import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { previewCatalogue } from '../preview/fixtures'
import { server } from '../test/server'
import { apiError } from '../test/handlers'
import Catalogue from './Catalogue'
import { formatDuration, formatPlayers } from './catalogueFormat'
import i18n from '../i18n'

vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u' }),
}))

const api = (path: string) => `${config.apiBaseUrl}${path}`

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderCatalogue() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/lead/catalogo']}>
        <Routes>
          <Route path="/lead/catalogo" element={<Catalogue />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** The folders of the shelf (the header nav has no list items). */
const folders = () => within(screen.getByRole('list')).getAllByRole('listitem')

describe('Catalogue', () => {
  it('lists the live cases with their genre, facts and price', async () => {
    renderCatalogue()
    expect(await screen.findByRole('heading', { level: 1, name: 'Catálogo' })).toBeInTheDocument()
    expect(folders()).toHaveLength(previewCatalogue.length)
    const port = folders()[2]
    expect(within(port).getByRole('heading', { name: 'Niebla en el puerto' })).toBeInTheDocument()
    expect(within(port).getByText('Noir')).toBeInTheDocument()
    expect(within(port).getByText('4–6')).toBeInTheDocument()
    expect(within(port).getByText('~2 h 30')).toBeInTheDocument()
    expect(within(port).getByText('Difícil')).toBeInTheDocument()
    expect(within(port).getByText(/16,99/)).toBeInTheDocument()
    expect(screen.getByText('05')).toBeInTheDocument()
    expect(screen.getByText('Casos a la venta')).toBeInTheDocument()
  })

  it('marks the cases already in the archive instead of pricing them', async () => {
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    const owned = folders()[0]
    expect(within(owned).getByText('En tu archivo')).toBeInTheDocument()
    expect(within(owned).queryByText(/€/)).not.toBeInTheDocument()
  })

  it('shows a case with only the fields the API sends today', async () => {
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    const bare = folders()[4]
    expect(within(bare).getByText('Sin portada')).toBeInTheDocument()
    expect(within(bare).queryByRole('term')).not.toBeInTheDocument()
    expect(within(bare).getByText(/16,99/)).toBeInTheDocument()
  })

  it('opens a case page from its folder', async () => {
    renderCatalogue()
    await userEvent.click(await screen.findByRole('link', { name: 'Niebla en el puerto' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/lead/catalogo/NBLA0451')
  })

  it('marks Catálogo as the current section', async () => {
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    const nav = screen.getByRole('navigation', { name: 'Secciones' })
    expect(within(nav).getByRole('link', { name: 'Catálogo' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows the empty state and a way back to Mis casos', async () => {
    server.use(http.get(api('/v1/api/catalogue/cases'), () => HttpResponse.json([])))
    renderCatalogue()
    expect(await screen.findByRole('heading', { name: 'El catálogo está vacío por ahora' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Volver a Mis casos' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/lead')
  })

  it('maps an error and retries', async () => {
    let calls = 0
    server.use(
      http.get(api('/v1/api/catalogue/cases'), () => {
        calls += 1
        return calls === 1 ? apiError(500, 'INTERNAL_SERVER_ERROR') : HttpResponse.json(previewCatalogue)
      }),
    )
    renderCatalogue()
    expect(await screen.findByRole('alert')).toHaveTextContent('No hemos podido abrir el catálogo')
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Catálogo' })).toBeInTheDocument()
  })

  it('still lists the catalogue when the archive cannot be read', async () => {
    server.use(http.get(api('/v1/api/cases'), () => apiError(500, 'INTERNAL_SERVER_ERROR')))
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    expect(screen.queryByText('En tu archivo')).not.toBeInTheDocument()
  })

  it('offers a retry when the catalogue is slow to load', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      server.use(http.get(api('/v1/api/catalogue/cases'), () => new Promise(() => undefined)))
      renderCatalogue()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(8_100)
      })
      expect(screen.getByRole('button', { name: 'Volver a intentarlo' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('catalogue formatting', () => {
  const t = i18n.t.bind(i18n)
  it('reads players as a range, or one number when fixed', () => {
    expect(formatPlayers({ min: 3, max: 6 }, t)).toBe('3–6')
    expect(formatPlayers({ min: 4, max: 4 }, t)).toBe('4')
  })
  it('reads durations in minutes under two hours, then hours', () => {
    expect(formatDuration(90, t)).toBe('~90 min')
    expect(formatDuration(120, t)).toBe('~2 h')
    expect(formatDuration(150, t)).toBe('~2 h 30')
  })
})
