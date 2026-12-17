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
  { id: 'c4', name: 'Mercedes', imageUrl: 'm.png' },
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
    // The corkboard stays until the wide strip has landed: the suspects are not given away while the tape flies in.
    expect(tab).toHaveAttribute('aria-selected', 'false')
    expect(screen.queryByRole('list', { name: 'Sospechosos' })).not.toBeInTheDocument()
    await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'), { timeout: 3000 })
    expect(await within(grid()).findAllByRole('listitem')).toHaveLength(4)
    expect(screen.getAllByText('Quedan 3 intentos').length).toBeGreaterThan(0)
    // The scene is taped off, and two strips stay on the board's edges, sliding in because it happened live.
    expect(screen.getByText('¿Quién fue?', { selector: 'strong' })).toBeInTheDocument()
    const edges = document.querySelectorAll('.acc__tape')
    expect(edges).toHaveLength(2)
    expect(edges[0]).toHaveClass('is-fresh')
  })

  it('shows the suspects at once when someone picks their tab before the tape is up', async () => {
    serve()
    await ready()
    serve(started)
    emit('accusation.started')
    fireEvent.click(await screen.findByRole('tab', { name: /Acusación/ }))
    expect(grid()).toBeInTheDocument()
    expect(screen.queryByText('¿Quién fue?', { selector: 'strong' })).not.toBeInTheDocument()
  })

  it('shows the suspects at once when a verdict lands before the tape is up', async () => {
    serve()
    await ready()
    serve(started)
    emit('accusation.started')
    await screen.findByText('¿Quién fue?', { selector: 'strong' })
    emit('accusation.failed', { characterId: 'c2', attemptsLeft: 2 })
    expect(grid()).toBeInTheDocument()
  })

  it('does not keep the old view behind an evidence left open, which would cover the tape', async () => {
    serve()
    await ready()
    const viewer = document.body.appendChild(document.createElement('dialog'))
    viewer.setAttribute('open', '')
    emit('accusation.started')
    expect(grid()).toBeInTheDocument()
    viewer.remove()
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
    await userEvent.click(screen.getByRole('tab', { name: /Corcho/ }))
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

  describe('the end', () => {
    // The moment itself is covered in FinaleMoment.test; here the wall goes straight to the end board.
    const original = window.matchMedia
    beforeEach(() => {
      window.matchMedia = ((q: string) => ({ ...original(q), matches: /reduced-motion/.test(q) || original(q).matches })) as typeof window.matchMedia
    })
    afterEach(() => {
      window.matchMedia = original
    })
    const board = () => screen.getByRole('region', { name: /Caso/ })

    it('solved: shuts the culprit in the cell, plays the door and reads out the walkthrough', async () => {
      serve(started)
      await ready()
      FakeEventSource.last.open()
      sound.unlock()
      const play = vi.spyOn(sound, 'play')
      serve({ ...started, status: 'FINISHED' })
      emit('accusation.succeeded', { characterId: 'c3' })
      emit('investigation.ended')
      expect(await screen.findByRole('heading', { name: 'Así fue' })).toBeInTheDocument()
      expect(await screen.findByText('Así fue: la llave.', { selector: '.report__body p' })).toBeInTheDocument()
      expect(board()).toHaveAccessibleName('Caso cerrado')
      expect(within(board()).getByAltText('Culpable')).toBeInTheDocument()
      expect(within(board()).getByText('Acertasteis al primer intento')).toBeInTheDocument()
      expect(screen.getByText('Caso resuelto. Fue Aurelio.')).toBeInTheDocument()
      expect(play).toHaveBeenCalledWith('cellDoor')
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
      expect(screen.queryByRole('list', { name: 'Sospechosos' })).not.toBeInTheDocument()
      expect(screen.getByText('Habéis resuelto el caso.')).toBeInTheDocument()
    })

    it('exhausted: names who was accused and who did it, with no celebration', async () => {
      serve({ ...started, accusationAttemptsLeft: 1, accusedCharacters: ['c1', 'c2'] })
      await ready()
      FakeEventSource.last.open()
      sound.unlock()
      const play = vi.spyOn(sound, 'play')
      serve({ ...started, status: 'FINISHED', accusationAttemptsLeft: 0, accusedCharacters: ['c1', 'c2', 'c4'] })
      emit('accusation.attemptsExhausted', { characterId: 'c4' })
      emit('investigation.ended')
      expect(await screen.findByText('Así fue: la llave.', { selector: '.report__body p' }, { timeout: 3000 })).toBeInTheDocument()
      expect(board()).toHaveAccessibleName('Caso sin resolver')
      expect(within(board()).getByText('Acusasteis a Elvira, Ramón y Mercedes')).toBeInTheDocument()
      expect(screen.getByText('Caso sin resolver. Fue Aurelio.')).toBeInTheDocument()
      expect(play).toHaveBeenCalledWith('wrong')
      expect(play).toHaveBeenCalledWith('sting')
      expect(play).not.toHaveBeenCalledWith('cellDoor')
    })

    it('goes on without the moment when the culprit cannot be read, and offers a retry', async () => {
      culprit = () => apiError(500, 'X')
      serve({ ...started, accusationAttemptsLeft: 1, accusedCharacters: ['c1', 'c2'] })
      await ready()
      FakeEventSource.last.open()
      serve({ ...started, status: 'FINISHED', accusationAttemptsLeft: 0, accusedCharacters: ['c1', 'c2', 'c4'] })
      emit('accusation.attemptsExhausted', { characterId: 'c4' })
      emit('investigation.ended')
      expect(await screen.findByText('La confesión no llega.', undefined, { timeout: 6000 })).toBeInTheDocument()
      expect(screen.getByText('Caso sin resolver.')).toBeInTheDocument()
      culprit = () => HttpResponse.json({ culprit: { id: 'c1', name: 'Elvira' }, walkthrough: 'Fue Elvira.' })
      await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
      expect(await screen.findByText('Fue Elvira.', { selector: '.report__body p' })).toBeInTheDocument()
    }, 10_000)

    it('after a refresh the end board is simply there: no moment, no sound, the whole report', async () => {
      culprit = () => HttpResponse.json({ culprit: { id: 'c3', name: 'Aurelio' }, walkthrough: 'Primero.\nSegundo.' })
      serve({ ...started, status: 'FINISHED', accusedCharacters: ['c1'] })
      const play = vi.spyOn(sound, 'play')
      mount()
      expect(await screen.findByText('Segundo.')).toBeInTheDocument()
      expect(screen.getByText('Primero.')).toBeInTheDocument()
      expect(screen.getByText('Acertasteis al segundo intento')).toBeInTheDocument()
      expect(screen.getByText('Antes: Elvira')).toBeInTheDocument()
      expect(document.querySelector('.finale-title')).not.toBeInTheDocument()
      expect(play).not.toHaveBeenCalled()
    })

    it('a case closed before the accusation keeps the closing stamp', async () => {
      serve({ ...base, status: 'FINISHED' })
      mount()
      await screen.findByText('Habéis resuelto el caso.')
      await waitFor(() => expect(document.querySelector('.display__end')).toBeInTheDocument())
      expect(screen.queryByRole('heading', { name: 'Así fue' })).not.toBeInTheDocument()
    })
  })

  it('shows a retry when the portraits cannot be read, then the suspects', async () => {
    serve(started)
    server.use(http.get(api('/v1/api/cases/:caseId/characters'), () => apiError(500, 'X')))
    await ready()
    expect(await screen.findByRole('alert')).toHaveTextContent('Tu mesa no responde')
    server.use(http.get(api('/v1/api/cases/:caseId/characters'), () => HttpResponse.json(people)))
    await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await within(grid()).findAllByRole('listitem')).toHaveLength(4)
  })
})
