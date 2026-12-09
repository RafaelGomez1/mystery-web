import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { seatStore } from '../seat/seatStore'
import { FakeEventSource } from '../test/FakeEventSource'
import { apiError } from '../test/handlers'
import { renderRoute } from '../test/render'
import { server } from '../test/server'
import DisplayLive from './DisplayLive'
import { sound } from './sound'

const api = (path: string) => `${config.apiBaseUrl}${path}`
const final = {
  id: 's3',
  number: 3,
  title: 'Quién fue',
  totalStages: 3,
  isLastStage: true,
  challenge: { type: 'culpritSelection' },
  hints: [],
  solutionRevealed: true,
  solution: 'Fue Don Aurelio, con la llave del revisor.',
}
const base = { id: 'inv-1', caseId: 'case-1', status: 'ONGOING', startedAt: 'x', accusationAttemptsLeft: 3, accusedCharacters: [], currentStage: final }
const started = { ...base, accusationStartedAt: '2026-12-06T11:00:00Z' }
const people = [
  { id: 'c1', name: 'Elvira', imageUrl: 'e.png' },
  { id: 'c2', name: 'Ramón', imageUrl: 'r.png' },
  { id: 'c3', name: 'Aurelio', imageUrl: 'a.png' },
]

let culprit: () => Response = () => HttpResponse.json({ culprit: { id: 'c3', name: 'Aurelio' }, walkthrough: 'Así fue: la llave.' })
function serve(state: object = base) {
  server.use(
    http.get(api('/v1/api/investigations/inv-1'), () => HttpResponse.json(state)),
    http.get(api('/v1/api/investigations/inv-1/board'), () => HttpResponse.json({ generalNotes: [], characterNotes: [] })),
    http.get(api('/v1/api/cases/:caseId/characters'), () => HttpResponse.json(people)),
    http.get(api('/v1/api/investigations/inv-1/culprit'), () => culprit()),
  )
}
const mount = () => renderRoute(<DisplayLive />, { path: '/display/inv-1', route: '/display/:investigationId' })
const emit = (type: string, payload: object = {}, replayed = false) => act(() => FakeEventSource.last.emit(type, { type, payload, replayed }))
async function ready(first = 'Quién fue') {
  mount()
  await screen.findByText(first)
  fireEvent.click(await screen.findByRole('button', { name: 'Seguir sin sonido' }))
}
const grid = () => screen.getByRole('list', { name: 'Sospechosos' })

describe('Display accusation', () => {
  beforeEach(() => {
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
    sound.reset()
    culprit = () => HttpResponse.json({ culprit: { id: 'c3', name: 'Aurelio' }, walkthrough: 'Así fue: la llave.' })
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DISPLAY' })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('has only the board and the evidences until the Lead opens the accusation', async () => {
    serve()
    await ready()
    expect(screen.getAllByRole('tab').map((t) => t.id)).toEqual(['view-tab-board', 'view-tab-evidences'])
    expect(screen.queryByRole('list', { name: 'Sospechosos' })).not.toBeInTheDocument()
  })

  it('moves onto the suspects the moment accusation.started arrives, even while someone is using the controller', async () => {
    serve()
    await ready()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    FakeEventSource.last.open()
    serve(started)
    emit('accusation.started')
    const tab = await screen.findByRole('tab', { name: /Acusación/ })
    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(await within(grid()).findAllByRole('listitem')).toHaveLength(3)
    expect(screen.getAllByText('Quedan 3 intentos').length).toBeGreaterThan(0)
    // The scene is taped off, and two strips stay on the board's edges, sliding in because it happened live.
    expect(screen.getByText('¿Quién fue?', { selector: 'strong' })).toBeInTheDocument()
    const edges = document.querySelectorAll('.acc__tape')
    expect(edges).toHaveLength(2)
    expect(edges[0]).toHaveClass('is-fresh')
  })

  it('opens straight on the suspects after a refresh when the accusation already started', async () => {
    serve({ ...started, accusationAttemptsLeft: 2, accusedCharacters: ['c1'] })
    await ready()
    expect(await screen.findByRole('tab', { name: /Acusación/ })).toHaveAttribute('aria-selected', 'true')
    const out = await screen.findByRole('listitem', { name: 'Elvira, inocente' })
    expect(out).not.toHaveClass('is-fresh') // a refresh shows the stamp, it does not replay it
    expect(within(out).getByText('Inocente')).toBeInTheDocument()
    // The edge tape is just there, with no moment and no slide.
    expect(document.querySelectorAll('.acc__tape:not(.is-fresh)')).toHaveLength(2)
    expect(screen.queryByText('¿Quién fue?', { selector: 'strong' })).not.toBeInTheDocument()
  })

  it('greys out and stamps the accused portrait with a sound, and stays on the suspects', async () => {
    serve(started)
    await ready()
    FakeEventSource.last.open()
    const play = vi.spyOn(sound, 'play')
    serve({ ...started, accusationAttemptsLeft: 2, accusedCharacters: ['c2'] })
    emit('accusation.failed', { characterId: 'c2', attemptsLeft: 2 })
    const out = await screen.findByRole('listitem', { name: 'Ramón, inocente' })
    expect(out).toHaveClass('is-fresh')
    expect(within(out).getByText('Inocente')).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('wrong')
    expect(screen.queryByText('Falso')).not.toBeInTheDocument() // no full-screen takeover for a wrong guess
    expect(await screen.findByText('Ramón es inocente.')).toBeInTheDocument()
    expect(screen.getAllByText('Quedan 2 intentos').length).toBeGreaterThan(0)
  })

  it('pulls the wall back to the suspects from the evidences when a wrong accusation lands', async () => {
    serve(started)
    await ready()
    FakeEventSource.last.open()
    await userEvent.click(screen.getByRole('tab', { name: /Pruebas/ }))
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveAttribute('aria-selected', 'true')
    emit('accusation.failed', { characterId: 'c1', attemptsLeft: 2 })
    expect(await screen.findByRole('tab', { name: /Acusación/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('lets the room look at the board and come back to the suspects', async () => {
    serve({ ...started, accusedCharacters: ['c1'] })
    await ready()
    await userEvent.click(screen.getByRole('tab', { name: /Tablero/ }))
    expect(screen.queryByRole('list', { name: 'Sospechosos' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /Acusación/ }))
    expect(await screen.findByRole('listitem', { name: 'Elvira, inocente' })).toBeInTheDocument()
  })

  it('does not animate a replayed verdict', async () => {
    serve({ ...started, accusedCharacters: ['c1'] })
    await ready()
    FakeEventSource.last.open()
    const play = vi.spyOn(sound, 'play')
    emit('accusation.failed', { characterId: 'c1', attemptsLeft: 2 }, true)
    expect(await screen.findByRole('listitem', { name: 'Elvira, inocente' })).not.toHaveClass('is-fresh')
    expect(play).not.toHaveBeenCalled()
  })

  it('solved: lights the culprit, stamps the case, plays the fanfare and tells the walkthrough', async () => {
    serve(started)
    await ready()
    FakeEventSource.last.open()
    sound.unlock()
    const play = vi.spyOn(sound, 'play')
    serve({ ...started, status: 'FINISHED' })
    emit('accusation.succeeded', { characterId: 'c3' })
    emit('investigation.ended')
    expect(await screen.findByText('Caso resuelto')).toBeInTheDocument()
    expect(grid()).toHaveClass('is-solved')
    const culpritCard = await screen.findByRole('listitem', { name: 'Aurelio, culpable' })
    expect(culpritCard).toHaveClass('is-culprit')
    expect(screen.getByRole('listitem', { name: 'Elvira' })).toHaveClass('is-dim')
    expect(await screen.findByRole('heading', { name: 'Así fue' })).toBeInTheDocument()
    expect(screen.getByText('Fue Don Aurelio, con la llave del revisor.')).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('solved')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.getByText('Habéis resuelto el caso.')).toBeInTheDocument()
  })

  it('exhausted: reads the culprit, dims everyone else and tells the walkthrough with no celebration', async () => {
    serve({ ...started, accusationAttemptsLeft: 1, accusedCharacters: ['c1', 'c2'] })
    await ready()
    FakeEventSource.last.open()
    const play = vi.spyOn(sound, 'play')
    serve({ ...started, status: 'FINISHED', accusationAttemptsLeft: 0, accusedCharacters: ['c1', 'c2', 'c4'] })
    emit('accusation.attemptsExhausted', { characterId: 'c2' })
    emit('investigation.ended')
    expect(await screen.findByText('Caso sin resolver')).toBeInTheDocument()
    expect(await screen.findByRole('listitem', { name: 'Aurelio, culpable' })).toHaveClass('is-culprit')
    expect(grid()).toHaveClass('is-exhausted')
    expect(await screen.findByText('Así fue: la llave.')).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('wrong')
    expect(play).not.toHaveBeenCalledWith('solved')
  })

  it('exhausted: offers a retry when the culprit cannot be read', async () => {
    culprit = () => apiError(500, 'X')
    serve({ ...started, status: 'FINISHED', accusationAttemptsLeft: 0, accusedCharacters: ['c1', 'c2', 'c3'] })
    await ready('Se han gastado todos los intentos.')
    FakeEventSource.last.open()
    emit('accusation.attemptsExhausted', { characterId: 'c3' })
    emit('investigation.ended')
    expect(await screen.findByText('No hemos podido leer quién fue.', undefined, { timeout: 4000 })).toBeInTheDocument()
    culprit = () => HttpResponse.json({ culprit: { id: 'c1', name: 'Elvira' }, walkthrough: 'Fue Elvira.' })
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Fue Elvira.')).toBeInTheDocument()
  })

  it('keeps the old closing stamp when a solved case is refreshed and nobody can say who did it', async () => {
    serve({ ...started, status: 'FINISHED' })
    mount()
    await screen.findByText('Habéis resuelto el caso.')
    await waitFor(() => expect(document.querySelector('.display__end')).toBeInTheDocument())
    expect(screen.queryByRole('list', { name: 'Sospechosos' })).not.toBeInTheDocument()
  })

  it('shows a retry when the portraits cannot be read, then the suspects', async () => {
    serve(started)
    server.use(http.get(api('/v1/api/cases/:caseId/characters'), () => apiError(500, 'X')))
    await ready()
    expect(await screen.findByRole('alert')).toHaveTextContent('No hemos podido abrir la mesa de investigación')
    server.use(http.get(api('/v1/api/cases/:caseId/characters'), () => HttpResponse.json(people)))
    await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await within(grid()).findAllByRole('listitem')).toHaveLength(3)
  })
})
