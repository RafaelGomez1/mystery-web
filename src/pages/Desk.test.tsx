import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { previewCases } from '../preview/fixtures'
import { seatStore } from '../seat/seatStore'
import { FakeEventSource } from '../test/FakeEventSource'
import { apiError } from '../test/handlers'
import { server } from '../test/server'
import Desk from './Desk'

const ALL = [
  'investigations:reveal-hint',
  'investigations:reveal-solution',
  'investigations:unlock-next-stage',
  'investigations:solve',
  'investigations:abandon',
]
const jwt = (permissions: string[]) => `h.${btoa(JSON.stringify({ permissions }))}.s`
let permissions = ALL

vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({
    userKey: 'u',
    getTokens: async () => ({ accessToken: jwt(permissions), idToken: 'id' }),
  }),
}))

const api = (path: string) => `${config.apiBaseUrl}${path}`
const ID = 'inv-1'
const CASE = previewCases[0]

type Hint = { id: string; number: number; text: string; revealed: boolean }
function state(over: Record<string, unknown> = {}, stage: Record<string, unknown> = {}) {
  const hints: Hint[] = [
    { id: 'h1', number: 1, text: 'Primera pista', revealed: true },
    { id: 'h2', number: 2, text: 'Segunda pista', revealed: false },
  ]
  return {
    id: ID,
    caseId: CASE.id,
    status: 'ONGOING',
    startedAt: '2026-12-06T10:00:00Z',
    hintsUsed: 1,
    accusationAttemptsLeft: 3,
    currentStage: {
      id: 's1',
      number: 1,
      title: 'La llamada',
      totalStages: 3,
      challenge: { type: 'question', text: '¿Quién llamó?' },
      hints,
      solutionRevealed: false,
      ...stage,
    },
    ...over,
  }
}
const serve = (body: () => object | Response) =>
  server.use(
    http.get(api(`/v1/api/investigations/${ID}`), () => {
      const b = body()
      return b instanceof Response ? b : HttpResponse.json(b)
    }),
  )

function renderDesk() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/lead/${ID}`]}>
        <Routes>
          <Route path="/lead" element={<p>lista de casos</p>} />
          <Route path="/lead/:investigationId" element={<Desk />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const seat = (code?: string) =>
  seatStore.save({ investigationId: ID, memberId: 'm-lead', role: 'LEAD' }, code)

describe('Desk', () => {
  beforeEach(() => {
    permissions = ALL
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows the abandoned screen without a local seat and never opens the stream', () => {
    renderDesk()
    expect(screen.getByRole('heading', { name: 'No podemos acceder a esta investigación' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a tus casos' })).toHaveAttribute('href', '/lead')
    expect(FakeEventSource.instances).toHaveLength(0)
  })

  it('shows the abandoned screen when the API answers 401 and the lead cannot retake the seat', async () => {
    seat()
    serve(() => apiError(401, 'UNAUTHORIZED'))
    server.use(http.post(api(`/v1/api/investigations/${ID}/members/lead`), () => apiError(401, 'UNAUTHORIZED')))
    renderDesk()
    expect(await screen.findByRole('link', { name: 'Ir a tus casos' })).toBeInTheDocument()
  })

  it('retakes the lead seat on a 401 and loads the desk once the cookie is back', async () => {
    seat()
    let registered = false
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/members/lead`), () => {
        registered = true
        return HttpResponse.json({ id: 'm-lead', role: 'LEAD' }, { status: 201 })
      }),
    )
    serve(() => (registered ? state() : apiError(401, 'UNAUTHORIZED')))
    renderDesk()
    expect(await screen.findByText('La llamada')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'No podemos acceder a esta investigación' })).not.toBeInTheDocument()
  })

  it('does not try to retake the seat for a detective', async () => {
    seatStore.save({ investigationId: ID, memberId: 'm-d', role: 'DETECTIVE', name: 'Zorro' })
    let posted = false
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/members/lead`), () => {
        posted = true
        return HttpResponse.json({})
      }),
    )
    serve(() => apiError(401, 'UNAUTHORIZED'))
    renderDesk()
    expect(await screen.findByRole('link', { name: 'Ir a tus casos' })).toBeInTheDocument()
    expect(posted).toBe(false)
  })

  it('shows a mapped error with retry when the state cannot be loaded', async () => {
    seat()
    let calls = 0
    serve(() => (++calls === 1 ? apiError(500, 'SOMETHING_NEW') : state()))
    renderDesk()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No hemos podido abrir la mesa de investigación')
    await userEvent.click(within(alert).getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByRole('tablist')).toBeInTheDocument()
  })

  it.each([
    ['CANCELED', 3, 'Investigación abandonada'],
    ['FINISHED', 0, 'Caso sin resolver'],
    ['FINISHED', 2, '¡Caso resuelto!'],
  ])('shows the end screen for %s with %i attempts left', async (status, attempts, title) => {
    seat()
    serve(() => state({ status, accusationAttemptsLeft: attempts }))
    renderDesk()
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a tus casos' })).toBeInTheDocument()
  })

  it('renders the desk: case title, stage, display code and the open stream', async () => {
    seat('04817352')
    serve(() => state())
    renderDesk()
    expect(screen.getByText('Cargando la etapa…')).toBeInTheDocument()
    expect(await screen.findByText(new RegExp(CASE.title))).toBeInTheDocument()
    expect(screen.getAllByText('Primera pista').length).toBeGreaterThan(0)
    expect(screen.getByText('0481')).toBeInTheDocument()
    expect(screen.getByText('7352')).toBeInTheDocument()
    expect(screen.getByText('0 4 8 1 7 3 5 2')).toBeInTheDocument()
    expect(FakeEventSource.last.url).toBe(api(`/v1/api/investigations/${ID}/events`))
    FakeEventSource.last.open()
    expect(await screen.findByText('En directo')).toBeInTheDocument()
  })

  it('hides the display code after a reload (sessionStorage only) ', async () => {
    seat()
    serve(() => state())
    renderDesk()
    expect(await screen.findByText(/Por seguridad, el código solo se muestra/)).toBeInTheDocument()
    expect(screen.queryByText('Escríbelo en la pantalla de la sala', { exact: false })).not.toBeInTheDocument()
  })

  it('switches tabs by click and with arrow keys, wrapping around', async () => {
    seat()
    serve(() => state())
    renderDesk()
    const tabs = await screen.findAllByRole('tab')
    expect(tabs).toHaveLength(4)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(tabs[2])
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    tabs[2].focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[3]).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowLeft}')
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowUp}{Enter}')
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('a')
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
  })

  it('reveals the next hint and re-reads the state', async () => {
    seat()
    let revealed = false
    let path = ''
    serve(() =>
      state({}, { hints: [
        { id: 'h1', number: 1, text: 'Primera pista', revealed: true },
        { id: 'h2', number: 2, text: 'Segunda pista', revealed },
      ] }),
    )
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/stages/s1/hints/h2/reveal`), ({ request }) => {
        path = new URL(request.url).pathname
        revealed = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Revelar pista 2' }))
    // Hint 2 is sealed (still readable to the Lead) until revealed; afterwards only the solution stays sealed.
    expect(screen.getAllByText('Sin revelar')).toHaveLength(2)
    await waitFor(() => expect(screen.getAllByText('Sin revelar')).toHaveLength(1))
    expect(path).toContain('/hints/h2/reveal')
  })

  it('reveals the solution after confirming, then unlocks the next stage', async () => {
    seat()
    let solution = false
    let unlocked = false
    serve(() => state({}, { solutionRevealed: solution, ...(solution ? { solution: 'Fue el revisor' } : {}) }))
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/stages/s1/reveal`), () => {
        solution = true
        return new HttpResponse(null, { status: 204 })
      }),
      http.post(api(`/v1/api/investigations/${ID}/stages/s1/unlock`), () => {
        unlocked = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Revelar la solución' }))
    const dialog = screen.getByRole('dialog', { name: '¿Revelar la solución?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revelar la solución' }))
    expect(await screen.findByText('Fue el revisor')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear la siguiente etapa' }))
    await waitFor(() => expect(unlocked).toBe(true))
  })

  it('shows the mapped error when a stage action fails', async () => {
    seat()
    serve(() => state())
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/stages/s1/hints/h2/reveal`), () => apiError(409, 'HINT_OUT_OF_ORDER')),
    )
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Revelar pista 2' }))
    expect(await screen.findByText('Esa pista no es la siguiente. Revela primero la anterior.')).toBeInTheDocument()
  })

  it('disables stage controls the account has no scope for', async () => {
    seat()
    permissions = []
    serve(() => state())
    renderDesk()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Revelar pista 2' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Abandonar la investigación' })).toBeDisabled()
  })

  it('issues an invite code from the actions tab', async () => {
    seat()
    serve(() => state())
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Generar código de invitación' }))
    expect(await screen.findByRole('timer')).toHaveTextContent('Caduca en')
    expect(screen.getByRole('button', { name: 'Generar un código nuevo' })).toBeInTheDocument()
  })

  it('shows the invite error when issuing fails', async () => {
    seat()
    serve(() => state())
    server.use(http.post(api(`/v1/api/investigations/${ID}/invite-code`), () => apiError(403, 'FORBIDDEN')))
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Generar código de invitación' }))
    expect(await screen.findByText('Tu cuenta no tiene permiso para hacer esto.')).toBeInTheDocument()
  })

  it('abandons after confirming and then shows the end screen', async () => {
    seat()
    let canceled = false
    serve(() => state({ status: canceled ? 'CANCELED' : 'ONGOING' }))
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/abandon`), () => {
        canceled = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Abandonar la investigación' }))
    const dialog = screen.getByRole('dialog', { name: '¿Abandonar la investigación?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Abandonar' }))
    expect(await screen.findByRole('heading', { name: 'Investigación abandonada' })).toBeInTheDocument()
  })

  it('cancelling the abandon dialog does not call the API', async () => {
    seat()
    let called = false
    serve(() => state())
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/abandon`), () => {
        called = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Abandonar la investigación' }))
    const dialog = screen.getByRole('dialog', { name: '¿Abandonar la investigación?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(called).toBe(false)
    expect(screen.getByRole('tablist')).toBeInTheDocument()
  })

  describe('final stage accusation', () => {
    const finalState = (left: number, status = 'ONGOING') =>
      state(
        { accusationAttemptsLeft: left, status },
        { number: 3, totalStages: 3, hints: [], challenge: { type: 'culpritSelection' } },
      )

    it('is not offered before the last stage', async () => {
      seat()
      serve(() => state())
      renderDesk()
      await screen.findByRole('tablist')
      expect(screen.queryByRole('heading', { name: 'Acusar' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Acusar a/ })).not.toBeInTheDocument()
    })

    it('accuses the wrong suspect, reports the attempts left, then the right one ends the case', async () => {
      seat()
      let left = 3
      let status = 'ONGOING'
      const bodies: unknown[] = []
      serve(() => finalState(left, status))
      server.use(
        http.post(api(`/v1/api/investigations/${ID}/solve`), async ({ request }) => {
          const body = (await request.json()) as { characterId: string }
          bodies.push(body)
          if (body.characterId === 'c3') status = 'FINISHED'
          else left -= 1
          return new HttpResponse(null, { status: 204 })
        }),
      )
      renderDesk()
      await userEvent.click(await screen.findByRole('radio', { name: /Elvira Montes/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira Montes' }))
      const dialog = screen.getByRole('dialog', { name: '¿Acusar a Elvira Montes?' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Sí, acusar' }))
      expect(await screen.findByText('Elvira Montes no es el culpable. Te quedan 2 intentos.')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('radio', { name: /Don Aurelio/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Acusar a Don Aurelio' }))
      await userEvent.click(
        within(screen.getByRole('dialog', { name: '¿Acusar a Don Aurelio?' })).getByRole('button', { name: 'Sí, acusar' }),
      )
      expect(await screen.findByRole('heading', { name: '¡Caso resuelto!' })).toBeInTheDocument()
      expect(bodies).toEqual([{ characterId: 'c1' }, { characterId: 'c3' }])
    })

    it('shows the mapped error when the accusation is rejected', async () => {
      seat()
      serve(() => finalState(3))
      server.use(http.post(api(`/v1/api/investigations/${ID}/solve`), () => apiError(409, 'STAGE_NOT_FINAL')))
      renderDesk()
      await userEvent.click(await screen.findByRole('radio', { name: /Elvira Montes/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira Montes' }))
      await userEvent.click(
        within(screen.getByRole('dialog', { name: '¿Acusar a Elvira Montes?' })).getByRole('button', { name: 'Sí, acusar' }),
      )
      expect(await screen.findByText('Aún no estáis en la última etapa. Todavía no se puede acusar.')).toBeInTheDocument()
    })
  })

  it('refreshes the state when the stream announces a change', async () => {
    seat()
    serve(() => state())
    renderDesk()
    await screen.findByRole('tablist')
    let reads = 0
    server.use(
      http.get(api(`/v1/api/investigations/${ID}`), () => {
        reads += 1
        return HttpResponse.json(state({ status: 'CANCELED' }))
      }),
    )
    FakeEventSource.last.open()
    FakeEventSource.last.emit('investigation.canceled', { sequence: 1, payload: {} })
    expect(await screen.findByRole('heading', { name: 'Investigación abandonada' })).toBeInTheDocument()
    expect(reads).toBeGreaterThan(0)
    expect(FakeEventSource.last.closed).toBe(true)
  })
})
