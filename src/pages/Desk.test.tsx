import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ENDING_HOLD_MS } from '../accusation/endingGate'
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
  'investigations:start-accusation',
  'investigations:abandon',
  'investigations:start-intro',
]
const jwt = (permissions: string[]) => `h.${btoa(JSON.stringify({ permissions }))}.s`
let permissions = ALL

const signOut = vi.fn()
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({
    userKey: 'u',
    userName: 'Lucía',
    signOut,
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

const HOLD = { ...ENDING_HOLD_MS }

describe('Desk', () => {
  beforeEach(() => {
    // The wait for the wall's moment has its own tests.
    Object.assign(ENDING_HOLD_MS, { solved: 0, exhausted: 0 })
    permissions = ALL
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
  })
  afterEach(() => {
    Object.assign(ENDING_HOLD_MS, HOLD)
    vi.unstubAllGlobals()
  })

  it('opens the briefing every time the desk loads, without remembering anything in the browser', async () => {
    seat()
    serve(() => state())
    const before = { ...localStorage }
    const view = renderDesk()
    const briefing = await screen.findByRole('dialog', { name: 'Instrucciones de servicio' })
    await userEvent.click(within(briefing).getByRole('button', { name: 'Saltar' }))
    expect(screen.queryByRole('dialog', { name: 'Instrucciones de servicio' })).not.toBeInTheDocument()
    expect({ ...localStorage }).toEqual(before)
    view.unmount()
    renderDesk()
    const again = await screen.findByRole('dialog', { name: 'Instrucciones de servicio' })
    expect(within(again).getByRole('button', { name: 'Saltar' })).toBeInTheDocument()
  })

  describe('the opening scene', () => {
    const intro = (phase: 'NOT_STARTED' | 'STARTED') => ({ kind: 'INTRO', id: 's0', title: 'La escena inicial', phase })
    const START = api(`/v1/api/investigations/${ID}/intro/start`)
    const FINISH = api(`/v1/api/investigations/${ID}/intro/finish`)
    async function openIntro(phase: 'NOT_STARTED' | 'STARTED') {
      seat()
      serve(() => ({ ...state(), currentStage: intro(phase) }))
      renderDesk()
      await userEvent.click(await screen.findByRole('button', { name: 'Saltar' }))
      await screen.findByRole('heading', { level: 1, name: 'La escena inicial' })
    }

    it('shows the scene masthead and the start card, with no stage, hints, steps or skip', async () => {
      await openIntro('NOT_STARTED')
      expect(screen.getByText(`${CASE.title} · Escena inicial`)).toBeInTheDocument()
      expect(screen.getByText(/La patrulla aún no ha visto el caso/)).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: '¿Todos en sus puestos?' })).toBeInTheDocument()
      expect(screen.getByText('Empieza cuando la patrulla esté lista. Todo arranca en el tablero.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Empezar la investigación' })).toBeEnabled()
      expect(screen.queryByRole('button', { name: 'Saltar la escena inicial' })).not.toBeInTheDocument()
      expect(screen.queryByText(/Etapa \d/)).not.toBeInTheDocument()
      expect(screen.queryByText(/Revelar pista/)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Destapar|Pasar a la siguiente/ })).not.toBeInTheDocument()
    })

    it('starts the scene: the button waits disabled while the order is on its way, then the card reads "playing"', async () => {
      let release!: () => void
      const gate = new Promise<void>((r) => (release = r))
      let phase: 'NOT_STARTED' | 'STARTED' = 'NOT_STARTED'
      const calls: (string | null)[] = []
      seat()
      serve(() => ({ ...state(), currentStage: intro(phase) }))
      server.use(
        http.post(START, async ({ request }) => {
          calls.push(request.headers.get('authorization'))
          await gate
          phase = 'STARTED'
          return new HttpResponse(null, { status: 204 })
        }),
      )
      renderDesk()
      await userEvent.click(await screen.findByRole('button', { name: 'Saltar' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Empezar la investigación' }))
      expect(await screen.findByRole('button', { name: 'Avisando al tablero…' })).toBeDisabled()
      release()
      expect(await screen.findByRole('heading', { name: 'Rodando en el tablero' })).toBeInTheDocument()
      expect(calls).toEqual([expect.stringMatching(/^Bearer /)])
      expect(screen.getByRole('button', { name: 'Saltar la escena inicial' })).toBeEnabled()
      expect(screen.queryByRole('button', { name: 'Empezar la investigación' })).not.toBeInTheDocument()
    })

    it('without the scope the start button is disabled with its reason', async () => {
      permissions = []
      await openIntro('NOT_STARTED')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Empezar la investigación' })).toBeDisabled())
      expect(screen.getByText('No tienes rango para empezar la investigación.')).toBeInTheDocument()
    })

    it('a failed start shows the reason line and lets the Inspector try again', async () => {
      seat()
      serve(() => ({ ...state(), currentStage: intro('NOT_STARTED') }))
      server.use(http.post(START, () => apiError(409, 'INVESTIGATION_NOT_ACTIVE')))
      renderDesk()
      await userEvent.click(await screen.findByRole('button', { name: 'Saltar' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Empezar la investigación' }))
      expect(await screen.findByText('La orden no ha llegado. Prueba otra vez.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Empezar la investigación' })).toBeEnabled()
    })

    it('while it plays: a playing card and a skip behind a confirmation; cancelling does nothing', async () => {
      const finish = vi.fn()
      server.use(http.post(FINISH, () => (finish(), new HttpResponse(null, { status: 204 }))))
      await openIntro('STARTED')
      expect(screen.getByRole('heading', { name: 'Rodando en el tablero' })).toBeInTheDocument()
      expect(screen.getByText('La patrulla está viendo la escena inicial. Al terminar, llega la etapa 1.')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Saltar la escena inicial' }))
      const confirm = screen.getByRole('dialog', { name: '¿Saltar la escena inicial?' })
      expect(within(confirm).getByText(/La escena no se puede volver a ver/)).toBeInTheDocument()
      await userEvent.click(within(confirm).getByRole('button', { name: 'Cancelar' }))
      expect(finish).not.toHaveBeenCalled()
    })

    it('confirming the skip finishes the scene as the Lead and the desk moves on to stage 1', async () => {
      let skipped = false
      const finish = vi.fn()
      seat()
      serve(() => (skipped ? state() : { ...state(), currentStage: intro('STARTED') }))
      server.use(
        http.post(FINISH, () => {
          finish()
          skipped = true
          return new HttpResponse(null, { status: 204 })
        }),
      )
      renderDesk()
      await userEvent.click(await screen.findByRole('button', { name: 'Saltar' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Saltar la escena inicial' }))
      await userEvent.click(within(screen.getByRole('dialog', { name: '¿Saltar la escena inicial?' })).getByRole('button', { name: 'Saltar la escena' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'La llamada' })).toBeInTheDocument()
      expect(finish).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('button', { name: 'Revelar pista 2' })).toBeInTheDocument()
    })

    it('a failed skip shows the reason line', async () => {
      server.use(http.post(FINISH, () => apiError(403, 'FORBIDDEN')))
      await openIntro('STARTED')
      await userEvent.click(screen.getByRole('button', { name: 'Saltar la escena inicial' }))
      await userEvent.click(within(screen.getByRole('dialog', { name: '¿Saltar la escena inicial?' })).getByRole('button', { name: 'Saltar la escena' }))
      expect(await screen.findByText('La orden no ha llegado. Prueba otra vez.')).toBeInTheDocument()
    })

    it('the stage.unlocked event brings stage 1', async () => {
      let started = false
      seat()
      serve(() => (started ? state() : { ...state(), currentStage: intro('STARTED') }))
      renderDesk()
      await userEvent.click(await screen.findByRole('button', { name: 'Saltar' }))
      await screen.findByRole('heading', { name: 'Rodando en el tablero' })
      started = true
      act(() => FakeEventSource.last.emit('stage.unlocked', { type: 'stage.unlocked', payload: {}, replayed: false, sequence: 1 }))
      expect(await screen.findByRole('heading', { level: 1, name: 'La llamada' })).toBeInTheDocument()
    })
  })

  it('reopens the briefing from the header help icon, as a guide to come back to', async () => {
    seat()
    serve(() => state())
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Instrucciones de servicio' }))
    const briefing = screen.getByRole('dialog', { name: 'Instrucciones de servicio' })
    expect(within(briefing).queryByRole('button', { name: 'Saltar' })).not.toBeInTheDocument()
    await userEvent.click(within(briefing).getByRole('button', { name: 'Cerrar la guía' }))
    expect(screen.queryByRole('dialog', { name: 'Instrucciones de servicio' })).not.toBeInTheDocument()
  })

  it('shows the abandoned screen without a local seat and never opens the stream', () => {
    renderDesk()
    expect(screen.getByRole('heading', { name: 'Caso fuera de tu jurisdicción' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a tus casos' })).toHaveAttribute('href', '/lead')
    // The board's ticket, used.
    expect(screen.getByText('Código del tablero')).toBeInTheDocument()
    expect(screen.getByText('Sin acceso')).toBeInTheDocument()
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
    expect(screen.queryByRole('heading', { name: 'Caso fuera de tu jurisdicción' })).not.toBeInTheDocument()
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
    expect(alert).toHaveTextContent('Tu mesa no responde')
    await userEvent.click(within(alert).getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByRole('tablist')).toBeInTheDocument()
  })

  it.each([
    ['CANCELED', 3, 'Archivado'],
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
    expect(screen.getByText('Abriendo la etapa…')).toBeInTheDocument()
    expect(await screen.findByText(new RegExp(CASE.title))).toBeInTheDocument()
    expect(screen.getAllByText('Primera pista').length).toBeGreaterThan(0)
    expect(screen.getByText('0481')).toBeInTheDocument()
    expect(screen.getByText('7352')).toBeInTheDocument()
    expect(screen.getByText('0 4 8 1 7 3 5 2')).toBeInTheDocument()
    expect(FakeEventSource.last.url).toBe(api(`/v1/api/investigations/${ID}/events?seat=lead`))
    FakeEventSource.last.open()
    expect(await screen.findByText('En directo')).toBeInTheDocument()
  })

  it('keeps the account (name and sign-out) in the top bar profile menu, not in the Sala tab', async () => {
    seat()
    serve(() => state())
    renderDesk()
    await userEvent.click((await screen.findAllByRole('tab'))[3])
    expect(screen.queryByRole('region', { name: 'Tu cuenta' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cuenta de Lucía' }))
    const account = screen.getByRole('group', { name: 'Tu cuenta' })
    expect(within(account).getByText('Lucía')).toBeInTheDocument()
    await userEvent.click(within(account).getByRole('button', { name: 'Cerrar sesión' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('hides the display code after a reload (sessionStorage only) ', async () => {
    seat()
    serve(() => state())
    renderDesk()
    expect(await screen.findByText(/Clasificado. Solo se ve donde abriste el caso/)).toBeInTheDocument()
    expect(screen.queryByText('Tecléalo en el tablero', { exact: false })).not.toBeInTheDocument()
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
    // Hint 2 and the solution are sealed until revealed; afterwards only the solution stays sealed.
    expect(screen.getAllByText(/Sellada/)).toHaveLength(2)
    await waitFor(() => expect(screen.getAllByText(/Sellada/)).toHaveLength(1))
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
    await userEvent.click(await screen.findByRole('button', { name: 'Destapar la solución' }))
    const dialog = screen.getByRole('dialog', { name: '¿Revelar la solución?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Destapar la solución' }))
    expect(await screen.findByText('Fue el revisor')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pasar a la siguiente etapa' }))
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
    expect(await screen.findByText('Por orden: primero la anterior.')).toBeInTheDocument()
  })

  it('disables stage controls the account has no scope for', async () => {
    seat()
    permissions = []
    serve(() => state())
    renderDesk()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Revelar pista 2' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Archivar' })).toBeDisabled()
  })

  it('shows who is at the table as just a number, named "N de servicio" for screen readers', async () => {
    seat()
    serve(() => state())
    renderDesk()
    const chip = await screen.findByRole('button', { name: /^\d+ de servicio$/ })
    expect(chip).toHaveAccessibleName(chip.getAttribute('title') ?? '')
    expect(chip.textContent).toMatch(/^\d+$/)
    await userEvent.click(chip)
    expect(await screen.findByRole('heading', { name: 'Reclutar detectives' })).toBeVisible()
  })

  it('issues an invite code from the actions tab', async () => {
    seat()
    serve(() => state())
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Expedir pase' }))
    // a laptop: the QR shows in Sala's card, with no window over the desk
    const inline = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('.qr-inline')
      if (!el) throw new Error('no inline QR yet')
      return el
    })
    expect(await within(inline).findByAltText(/código qr/i)).toBeInTheDocument()
    expect(within(inline).getByText('Válido durante 10 minutos.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Únete a la patrulla' })).not.toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  it('shows the invite error when issuing fails', async () => {
    seat()
    serve(() => state())
    server.use(http.post(api(`/v1/api/investigations/${ID}/invite-code`), () => apiError(403, 'FORBIDDEN')))
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Expedir pase' }))
    expect(await screen.findByText('No tienes rango para esto.')).toBeInTheDocument()
  })

  it('abandons after confirming and then shows the end screen', async () => {
    seat()
    let canceled = false
    let retakes = 0
    // A canceled investigation cannot be read again, not even by its Lead.
    serve(() => (canceled ? apiError(401, 'UNAUTHORIZED') : state()))
    server.use(
      http.post(api(`/v1/api/investigations/${ID}/abandon`), () => {
        canceled = true
        return new HttpResponse(null, { status: 204 })
      }),
      http.post(api(`/v1/api/investigations/${ID}/members/lead`), () => {
        retakes++
        return apiError(401, 'UNAUTHORIZED')
      }),
    )
    renderDesk()
    await userEvent.click(await screen.findByRole('button', { name: 'Archivar' }))
    const dialog = screen.getByRole('dialog', { name: '¿Archivar el caso?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Archivar' }))
    expect(await screen.findByRole('heading', { name: 'Archivado' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a tus casos' })).toHaveAttribute('href', '/lead')
    // The desk was left on purpose: it stays on this screen once the read fails, and never tries to take the seat back.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(screen.getByRole('heading', { name: 'Archivado' })).toBeInTheDocument()
    expect(retakes).toBe(0)
  })

  it('shows the archived screen when the case is archived from another device', async () => {
    seat()
    let canceled = false
    serve(() => (canceled ? apiError(401, 'UNAUTHORIZED') : state()))
    renderDesk()
    await screen.findByRole('button', { name: 'Archivar' })
    canceled = true
    act(() => FakeEventSource.last.emit('investigation.canceled', { payload: {} }))
    expect(await screen.findByRole('heading', { name: 'Archivado' })).toBeInTheDocument()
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
    await userEvent.click(await screen.findByRole('button', { name: 'Archivar' }))
    const dialog = screen.getByRole('dialog', { name: '¿Archivar el caso?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(called).toBe(false)
    expect(screen.getByRole('tablist')).toBeInTheDocument()
  })

  describe('final stage accusation', () => {
    type Final = { left?: number; status?: string; started?: boolean; accused?: string[] }
    const finalState = ({ left = 3, status = 'ONGOING', started = true, accused = [] }: Final = {}) =>
      state(
        {
          accusationAttemptsLeft: left,
          status,
          accusedCharacters: accused,
          ...(started ? { accusationStartedAt: '2026-12-06T11:00:00Z' } : {}),
        },
        { number: 3, totalStages: 3, isLastStage: true, hints: [], challenge: { type: 'culpritSelection' } },
      )
    // The board's mugshot picker uses radios too: scope suspect queries to the accusation grid.
    const suspects = async () => within(await screen.findByRole('list', { name: 'Sospechosos' }))
    const confirm = async (name: string) => {
      await userEvent.click(await (await suspects()).findByRole('radio', { name: new RegExp(name) }))
      await userEvent.click(screen.getByRole('button', { name: `Acusar a ${name}` }))
      await userEvent.click(within(screen.getByRole('dialog', { name: `¿Acusar a ${name}?` })).getByRole('button', { name: 'Acusar' }))
    }
    const emitEvent = (type: string, payload: object = {}) =>
      act(() => FakeEventSource.last.emit(type, { type, payload, replayed: false, sequence: 1 }))
    const culprit = () =>
      server.use(http.get(api(`/v1/api/investigations/${ID}/culprit`), () => HttpResponse.json({ culprit: { id: 'c3', name: 'Don Aurelio' }, walkthrough: 'La llave.\nEl billete.' })))

    it('is not offered before the last stage', async () => {
      seat()
      serve(() => state())
      renderDesk()
      await screen.findByRole('tablist')
      expect(screen.queryByRole('heading', { name: 'Acusar' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Acusar a|Iniciar acusación/ })).not.toBeInTheDocument()
    })

    it('shows only the start button until the Lead opens the accusation, then the portraits', async () => {
      seat()
      let started = false
      serve(() => finalState({ started }))
      server.use(
        http.post(api(`/v1/api/investigations/${ID}/accusation/start`), () => {
          started = true
          return new HttpResponse(null, { status: 204 })
        }),
      )
      renderDesk()
      const start = await screen.findByRole('button', { name: 'Iniciar acusación' })
      expect(screen.queryByRole('list', { name: 'Sospechosos' })).not.toBeInTheDocument()
      await userEvent.click(start)
      expect(await (await suspects()).findByRole('radio', { name: /Elvira Montes/ })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Iniciar acusación' })).not.toBeInTheDocument()
    })

    it('rules out a wrong suspect from the state and the event, then the right one ends the case with a sheet', async () => {
      seat()
      let left = 3
      let status = 'ONGOING'
      let accused: string[] = []
      const bodies: unknown[] = []
      serve(() => finalState({ left, status, accused }))
      server.use(
        http.post(api(`/v1/api/investigations/${ID}/solve`), async ({ request }) => {
          const body = (await request.json()) as { characterId: string }
          bodies.push(body)
          if (body.characterId === 'c3') status = 'FINISHED'
          else {
            left -= 1
            accused = [...accused, body.characterId]
          }
          return new HttpResponse(null, { status: 204 })
        }),
      )
      culprit()
      renderDesk()
      await confirm('Elvira Montes')
      FakeEventSource.last.open()
      emitEvent('accusation.failed', { characterId: 'c1', attemptsLeft: 2 })
      expect(await (await suspects()).findByRole('radio', { name: 'Elvira Montes, inocente' })).toBeDisabled()
      expect(screen.getAllByText('Quedan 2 intentos').length).toBeGreaterThan(0)

      await confirm('Don Aurelio')
      emitEvent('accusation.succeeded', { characterId: 'c3' })
      expect(await screen.findByRole('heading', { name: '¡Caso resuelto!' })).toBeInTheDocument()
      const sheet = await screen.findByRole('dialog', { name: 'Caso resuelto' })
      expect(await within(sheet).findByText('El billete.')).toBeInTheDocument()
      expect(sheet).toHaveTextContent('Fue Don Aurelio.')
      expect(sheet).toHaveTextContent('Acertasteis al segundo intento')
      expect(sheet).toHaveTextContent('Antes: Elvira Montes')
      expect(bodies).toEqual([{ characterId: 'c1' }, { characterId: 'c3' }])
      await userEvent.click(within(sheet).getByRole('button', { name: 'Cerrar' }))
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Caso resuelto' })).not.toBeInTheDocument())
      expect(screen.getByText('Fue Don Aurelio. Habéis señalado al culpable.')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Leer «Sentencia»' }))
      expect(screen.getByRole('dialog', { name: 'Caso resuelto' })).toHaveTextContent('La llave.')
    })

    it('keeps who was ruled out after a refresh: the state alone is enough', async () => {
      seat()
      serve(() => finalState({ left: 1, accused: ['c1', 'c2'] }))
      renderDesk()
      const grid = await suspects()
      expect(await grid.findByRole('radio', { name: 'Elvira Montes, inocente' })).toBeDisabled()
      expect(grid.getByRole('radio', { name: 'Ramón el revisor, inocente' })).toBeDisabled()
      expect(grid.getByRole('radio', { name: 'Don Aurelio' })).toBeEnabled()
      expect(screen.getAllByText('Queda 1 intento').length).toBeGreaterThan(0)
    })

    it('names who did it and everyone accused when the attempts run out', async () => {
      seat()
      culprit()
      serve(() => finalState({ left: 0, status: 'FINISHED', accused: ['c1', 'c2'] }))
      renderDesk()
      await screen.findByRole('heading', { name: 'Caso sin resolver' })
      FakeEventSource.last.open()
      emitEvent('accusation.attemptsExhausted', { characterId: 'c2' })
      const sheet = await screen.findByRole('dialog', { name: 'Caso sin resolver' })
      expect(await within(sheet).findByText('La llave.')).toBeInTheDocument()
      expect(sheet).toHaveTextContent('Fue Don Aurelio.')
      expect(sheet).toHaveTextContent('Tres tiros, tres fallos')
      expect(sheet).toHaveTextContent('Acusasteis a Elvira Montes y Ramón el revisor')
    })

    it('a case closed before anyone was accused offers no story', async () => {
      seat()
      culprit()
      serve(() => finalState({ status: 'FINISHED', started: false }))
      renderDesk()
      await screen.findByRole('heading', { name: '¡Caso resuelto!' })
      expect(screen.queryByRole('button', { name: 'Leer «Sentencia»' })).not.toBeInTheDocument()
    })

    it('ignores a replayed verdict: no sheet after a reconnect', async () => {
      seat()
      serve(() => finalState({ left: 3, status: 'FINISHED' }))
      renderDesk()
      await screen.findByRole('heading', { name: '¡Caso resuelto!' })
      FakeEventSource.last.open()
      act(() => FakeEventSource.last.emit('accusation.succeeded', { type: 'accusation.succeeded', payload: { characterId: 'c3' }, replayed: true, sequence: 2 }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('shows the mapped error when the accusation is rejected', async () => {
      seat()
      serve(() => finalState())
      server.use(http.post(api(`/v1/api/investigations/${ID}/solve`), () => apiError(409, 'STAGE_NOT_FINAL')))
      renderDesk()
      await confirm('Elvira Montes')
      expect(await screen.findByText('Aún no hay pruebas para acusar. Llega a la última etapa.')).toBeInTheDocument()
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
    expect(await screen.findByRole('heading', { name: 'Archivado' })).toBeInTheDocument()
    expect(reads).toBeGreaterThan(0)
    expect(FakeEventSource.last.closed).toBe(true)
  })
})
