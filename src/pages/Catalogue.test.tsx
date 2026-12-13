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
import { difficultyLevel, durationLevel, formatDuration, formatPlayers } from './catalogueFormat'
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
    expect(within(port).getByText('Asesinato')).toBeInTheDocument()
    expect(within(port).getByText('4–6')).toBeInTheDocument()
    expect(within(port).getByText('~2 h 30')).toBeInTheDocument()
    expect(within(port).getByText('Difícil')).toBeInTheDocument()
    expect(within(port).getByText(/16,99/)).toBeInTheDocument()
    expect(screen.getByText('05')).toBeInTheDocument()
    expect(screen.getByText('Casos a la venta')).toBeInTheDocument()
  })

  it('draws difficulty as a meter at its level and levels the duration', async () => {
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    const port = folders()[2]
    const difficulty = within(port).getByText('Difícil').closest('div')!
    expect(difficulty).toHaveAttribute('data-fact', 'difficulty')
    expect(difficulty).toHaveAttribute('data-level', '3')
    expect(difficulty.querySelector('.fact-meter')).not.toBeNull()
    expect(within(port).getByText('~2 h 30').closest('div')).toHaveAttribute('data-level', '3')
    expect(within(folders()[0]).getByText('Fácil').closest('div')).toHaveAttribute('data-level', '1')
  })

  it('keeps the plain difficulty glyph for a code it has no level for', async () => {
    server.use(http.get(api('/v1/api/catalogue/cases'), () => HttpResponse.json([{ ...previewCatalogue[2], difficulty: 'BRUTAL' }])))
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    const difficulty = within(folders()[0]).getByText('BRUTAL').closest('div')!
    expect(difficulty).not.toHaveAttribute('data-level')
    expect(difficulty.querySelector('.fact-meter')).toBeNull()
  })

  it('marks the cases already in the archive instead of pricing them', async () => {
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    const owned = folders()[0]
    expect(within(owned).getByText('En tu archivo')).toBeInTheDocument()
    expect(within(owned).queryByText(/€/)).not.toBeInTheDocument()
  })

  it('shows the title in place of a cover that is not uploaded yet', async () => {
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    const bare = folders()[4]
    expect(within(bare).getByText('Sin portada')).toBeInTheDocument()
    expect(within(bare).queryByRole('img')).not.toBeInTheDocument()
    expect(within(bare).getByText('Robo')).toBeInTheDocument()
  })

  it('shows the cover from the URL the list sends', async () => {
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    expect(within(folders()[2]).getByRole('img', { name: 'Portada de Niebla en el puerto' })).toHaveAttribute(
      'src',
      previewCatalogue[2].coverUrl,
    )
  })

  it('shows a genre code it has no label for as sent', async () => {
    server.use(http.get(api('/v1/api/catalogue/cases'), () => HttpResponse.json([{ ...previewCatalogue[2], genre: 'HEIST' }])))
    renderCatalogue()
    await screen.findByRole('heading', { level: 1, name: 'Catálogo' })
    expect(within(folders()[0]).getByText('HEIST')).toBeInTheDocument()
  })

  it('opens a case page from its folder', async () => {
    renderCatalogue()
    await userEvent.click(await screen.findByRole('link', { name: 'Niebla en el puerto' }))
    expect(screen.getByTestId('where')).toHaveTextContent(`/lead/catalogo/${previewCatalogue[2].id}`)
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
    expect(await screen.findByRole('heading', { name: 'Sin casos nuevos' })).toBeInTheDocument()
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
    expect(await screen.findByRole('alert')).toHaveTextContent('El catálogo no aparece')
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
  it('levels a difficulty code from 1 to 3, and leaves an unknown one without a level', () => {
    expect(difficultyLevel('EASY')).toBe(1)
    expect(difficultyLevel('MEDIUM')).toBe(2)
    expect(difficultyLevel('HARD')).toBe(3)
    expect(difficultyLevel('BRUTAL')).toBeUndefined()
  })
  it('levels a duration: under 90 minutes, up to two hours, beyond', () => {
    expect(durationLevel(60)).toBe(1)
    expect(durationLevel(89)).toBe(1)
    expect(durationLevel(90)).toBe(2)
    expect(durationLevel(120)).toBe(2)
    expect(durationLevel(121)).toBe(3)
  })
})
