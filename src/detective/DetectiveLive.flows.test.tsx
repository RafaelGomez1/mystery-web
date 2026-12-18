import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ENDING_HOLD_MS } from '../accusation/endingGate'
import { config } from '../config'
import { seatStore } from '../seat/seatStore'
import { FakeEventSource } from '../test/FakeEventSource'
import { apiError } from '../test/handlers'
import { renderRoute } from '../test/render'
import { server } from '../test/server'
import DetectiveLive from './DetectiveLive'

const api = (path: string) => `${config.apiBaseUrl}${path}`
const stage = {
  id: 's1',
  number: 1,
  title: 'La llamada',
  totalStages: 3,
  challenge: { type: 'question', text: '¿Desde dónde se llamó?' },
  hints: [{ id: 'h1', number: 1, text: 'Mira la hora.', revealed: true }],
}
const investigation = { id: 'inv-1', caseId: 'case-1', status: 'ONGOING', startedAt: 'x', currentStage: stage }
const people = [
  { id: 'c1', name: 'Ana Ruiz', imageUrl: 'a.png' },
  { id: 'c2', name: 'Bruno Gil', imageUrl: 'b.png' },
]

function serve({ state = investigation as object | number, characters = people as object[] | number } = {}) {
  server.use(
    http.get(api('/v1/api/investigations/inv-1'), () => (typeof state === 'number' ? apiError(state, 'X') : HttpResponse.json(state))),
    http.get(api('/v1/api/cases/:caseId/characters'), () => (typeof characters === 'number' ? apiError(characters, 'X') : HttpResponse.json(characters))),
    http.get(api('/v1/api/investigations/inv-1/culprit'), () => HttpResponse.json({ culprit: { id: 'c2', name: 'Bruno Gil' }, walkthrough: 'Bruno tenía la llave.' })),
  )
}

const mount = () => renderRoute(<DetectiveLive />, { path: '/detective/inv-1', route: '/detective/:investigationId' })
const emit = (type: string, extra: object = {}) => act(() => FakeEventSource.last.emit(type, { type, payload: {}, replayed: false, ...extra }))

function viewport(width: number) {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    return { ...original(query), matches: min ? width >= Number(min[1]) : false }
  }) as typeof window.matchMedia
  return () => void (window.matchMedia = original)
}

const HOLD = { ...ENDING_HOLD_MS }

describe('DetectiveLive flows', () => {
  let restore = () => undefined as void
  beforeEach(() => {
    // The wait for the wall's moment has its own tests.
    Object.assign(ENDING_HOLD_MS, { solved: 0, exhausted: 0 })
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DETECTIVE', name: 'Lince Astuto' })
    restore = () => undefined
  })
  afterEach(() => {
    Object.assign(ENDING_HOLD_MS, HOLD)
    restore()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('lands on Evidencias with the stage above the documents, and keeps the suspects in their own section', async () => {
    serve()
    mount()
    expect(await screen.findByText('Mira la hora.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Ver a Ana Ruiz' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'La llamada' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Etapa 1 de 3')).toBeInTheDocument()
  })

  it('switches between the two sections with the tabs and marks the current one', async () => {
    restore = viewport(375)
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    const tabs = within(screen.getByRole('tablist', { name: 'Secciones' }))
    expect(tabs.getAllByRole('tab')).toHaveLength(2)
    const evidenceTab = tabs.getByRole('tab', { name: /Pruebas/ })
    const peopleTab = tabs.getByRole('tab', { name: /Sospechosos/ })
    expect(evidenceTab).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(peopleTab)
    expect(peopleTab).toHaveAttribute('aria-selected', 'true')
    expect(evidenceTab).toHaveAttribute('aria-selected', 'false')
    expect(await screen.findByRole('button', { name: 'Ver a Ana Ruiz' })).toBeInTheDocument()
  })

  it('a new stage puts the dot on the Evidencias tab', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    await userEvent.click(screen.getByRole('tab', { name: /Sospechosos/ }))
    emit('stage.unlocked')
    expect(await screen.findByText('Pruebas nuevas')).toBeInTheDocument()
    expect(screen.getByText('Nueva etapa del caso.')).toBeInTheDocument()
  })

  it('a hint event while Evidencias is open announces it and marks the newest card, with no dot', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    emit('stage.hintRevealed')
    expect(await screen.findByText('Nueva pista revelada.')).toBeInTheDocument()
    expect(screen.queryByText('Pruebas nuevas')).not.toBeInTheDocument()
    expect(await screen.findByText(/Nueva$/)).toBeInTheDocument()
  })

  it('opens the finale on a solved case: who did it and how, closed and read again from the end screen', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    await screen.findByText('Ana Ruiz')
    emit('accusation.succeeded', { payload: { characterId: 'c2' } })
    const sheet = await screen.findByRole('dialog', { name: 'Caso resuelto' })
    expect(await within(sheet).findByText('Bruno tenía la llave.')).toBeInTheDocument()
    expect(sheet).toHaveTextContent('Fue Bruno Gil.')
    expect(sheet).toHaveTextContent('Acertasteis al primer intento')
    expect(screen.queryByText('Lo tenéis. Caso cerrado.')).not.toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Fue Bruno Gil. Caso archivado.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Leer «Sentencia»' }))
    expect(screen.getByRole('dialog', { name: 'Caso resuelto' })).not.toHaveClass('is-live')
  })

  it('keeps the ending off the screen until the wall has had its moment, though the stream already ended', async () => {
    ENDING_HOLD_MS.solved = 300
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    await screen.findByText('Ana Ruiz')
    emit('accusation.succeeded', { payload: { characterId: 'c2' } })
    emit('investigation.ended')
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Mira la hora.')).toBeInTheDocument()
    expect(screen.queryByText(/Bruno Gil\./)).not.toBeInTheDocument()
    expect(await screen.findByRole('dialog', { name: 'Caso resuelto' })).toBeInTheDocument()
  })

  it('running out of attempts opens the unsolved finale with everyone the room accused', async () => {
    serve()
    mount()
    await screen.findByText('Ana Ruiz')
    emit('accusation.failed', { payload: { characterId: 'c1' } })
    emit('accusation.attemptsExhausted', { payload: { characterId: 'zzz' } })
    const sheet = await screen.findByRole('dialog', { name: 'Caso sin resolver' })
    expect(sheet).toHaveTextContent('Tres tiros, tres fallos')
    expect(sheet).toHaveTextContent('Acusasteis a Ana Ruiz')
    expect(await within(sheet).findByText('Bruno tenía la llave.')).toBeInTheDocument()
  })

  it('a wrong accusation of someone the characters list does not know uses the anonymous text', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    emit('accusation.failed', { payload: { characterId: 'zzz' } })
    expect(await screen.findByText('Tiene coartada.')).toBeInTheDocument()
  })

  it('the outcome sheet dismisses itself after a few seconds', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    vi.useFakeTimers({ shouldAdvanceTime: true })
    emit('accusation.failed')
    expect(screen.getByText('Inocente')).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(6100))
    expect(screen.queryByText('Inocente')).not.toBeInTheDocument()
  })

  it('shows the closed-case page when the investigation is already finished, with no connection lamp', async () => {
    serve({ state: { ...investigation, status: 'FINISHED' } })
    mount()
    expect(await screen.findByRole('heading', { name: 'Fin de las diligencias' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Secciones' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Cuaderno de campo' })).not.toBeInTheDocument()
  })

  it('shows an anonymous header for a seat without a name', async () => {
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DETECTIVE' })
    serve()
    mount()
    expect(await screen.findByText('Detective', { selector: '.who' })).toBeInTheDocument()
  })

  it('offers a retry when the investigation cannot be read, and recovers', async () => {
    serve({ state: 500 })
    mount()
    expect(await screen.findByText('Tu mesa no responde')).toBeInTheDocument()
    serve()
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('Mira la hora.')).toBeInTheDocument()
  })

  it('shows a loading message while the stage is not known yet', async () => {
    serve({ state: { ...investigation, currentStage: undefined } })
    mount()
    expect(await screen.findByText('Abriendo la etapa…')).toBeInTheDocument()
  })

  it('shows characters errors with a retry that reads again', async () => {
    serve({ characters: 500 })
    mount()
    expect(await screen.findByText('No se han podido cargar los personajes.')).toBeInTheDocument()
    serve()
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByRole('button', { name: 'Ver a Ana Ruiz' })).toBeInTheDocument()
  })

  // The API answers 401 to a seat that was removed, the same as for an archived case.
  it.each([401, 403] as const)('tells a removed detective they left, once the stream closes for a seat that is gone (%i)', async (status) => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    act(() => FakeEventSource.last.open())
    serve({ state: status })
    act(() => FakeEventSource.last.fail(true))
    expect(await screen.findByText('Te han retirado del caso')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Usar otro pase' }))
    expect(seatStore.get('inv-1', 'DETECTIVE')).toBeUndefined()
  })

  it('keeps the case on screen when the stream only drops (network blip)', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    act(() => FakeEventSource.last.open())
    act(() => FakeEventSource.last.fail(true))
    await waitFor(() => expect(screen.getByText('Mira la hora.')).toBeInTheDocument())
    expect(screen.queryByText('Te han retirado del caso')).not.toBeInTheDocument()
  })

  it('the abandoned page leads back to join and forgets the seat', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    emit('investigation.canceled')
    await userEvent.click(await screen.findByRole('link', { name: 'Usar otro pase' }))
    expect(seatStore.get('inv-1', 'DETECTIVE')).toBeUndefined()
  })

  it('retries the stage read from the Case section when the stage is missing and the refresh failed', async () => {
    serve({ state: { ...investigation, currentStage: undefined } })
    const { client } = mount()
    await screen.findByText('Abriendo la etapa…')
    serve({ state: 500 })
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['investigation', 'inv-1'] })
    })
    expect(await screen.findByText('No se ha podido leer la etapa.')).toBeInTheDocument()
    serve()
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('Mira la hora.')).toBeInTheDocument()
  })

  describe('accusation', () => {
    it('marks a wrongly accused character as ruled out, from the live event, and keeps it after the sheet closes', async () => {
      serve()
      mount()
      await screen.findByRole('button', { name: 'Ver a Ana Ruiz' })
      act(() => FakeEventSource.last.open())
      emit('accusation.failed', { payload: { characterId: 'c1' } })
      expect(await screen.findByRole('button', { name: /Descartado\s+Ana Ruiz/ })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Ver a Bruno Gil' })).toBeInTheDocument()
      emit('accusation.failed', { payload: { characterId: 'c1' } })
      expect(screen.getAllByText('Descartado')).toHaveLength(1)
    })

    it('does not mark anyone for a replayed verdict', async () => {
      serve()
      mount()
      await screen.findByRole('button', { name: 'Ver a Ana Ruiz' })
      act(() => FakeEventSource.last.open())
      emit('accusation.failed', { replayed: true, payload: { characterId: 'c1' } })
      expect(screen.queryByText('Descartado')).not.toBeInTheDocument()
    })

    it('shows the finale sheet with the culprit and buzzes the phone', async () => {
      const buzz = vi.fn()
      Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
      serve()
      mount()
      await screen.findByRole('button', { name: 'Ver a Ana Ruiz' })
      act(() => FakeEventSource.last.open())
      emit('accusation.succeeded', { payload: { characterId: 'c2' } })
      expect(await within(await screen.findByRole('dialog', { name: 'Caso resuelto' })).findByText('Fue Bruno Gil.')).toBeInTheDocument()
      // The buzz waits for the lamp.
      await waitFor(() => expect(buzz).toHaveBeenCalledWith([120, 60, 120, 60, 320]), { timeout: 3000 })
      Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
    })

    it('takes the ruled-out list from the state when the API provides it', async () => {
      serve({ state: { ...investigation, accusedCharacters: ['c2'] } })
      mount()
      expect(await screen.findByRole('button', { name: /Descartado\s+Bruno Gil/ })).toBeInTheDocument()
    })
  })

  it('echoes a new stage with a tape strip naming it, and a revealed solution with where to read it', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    serve({ state: { ...investigation, currentStage: { ...stage, id: 's2', number: 2, title: 'El andén' } } })
    emit('stage.unlocked')
    expect(await screen.findByText('Etapa 2 desbloqueada')).toBeInTheDocument()
    emit('stage.solutionRevealed')
    expect(await screen.findByText('Solución revelada')).toBeInTheDocument()
    expect(screen.getByText('Está en el expediente')).toBeInTheDocument()
    expect(screen.queryByText('Etapa 2 desbloqueada')).not.toBeInTheDocument()
    expect(screen.getByText('Solución revelada. Está en el expediente.')).toHaveAttribute('role', 'status')
  })

  it('adds the revealed solution to the case file, marked as new until the detective leaves it', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    const tabs = within(screen.getByRole('tablist', { name: 'Secciones' }))
    await userEvent.click(tabs.getByRole('tab', { name: /Sospechosos/ }))

    serve({ state: { ...investigation, currentStage: { ...stage, solutionRevealed: true, solution: 'Desde la cabina.', walkthrough: 'El registro lo dice.' } } })
    emit('stage.solutionRevealed')
    expect(await screen.findByText('Desde la cabina.')).toBeInTheDocument()
    expect(screen.getByText('El registro lo dice.')).toBeInTheDocument()
    expect(screen.getByText('Pruebas nuevas')).toBeInTheDocument()

    await userEvent.click(tabs.getByRole('tab', { name: /Pruebas/ }))
    expect(screen.getByRole('heading', { name: /Solución\s*· Nueva/ })).toBeInTheDocument()
    await userEvent.click(tabs.getByRole('tab', { name: /Sospechosos/ }))
    expect(screen.queryByRole('heading', { name: /Solución\s*· Nueva/, hidden: true })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Solución', hidden: true })).toBeInTheDocument()
  })

  it('shows no strip for a replayed event', async () => {
    serve()
    mount()
    await screen.findByText('Mira la hora.')
    emit('stage.solutionRevealed', { replayed: true })
    expect(screen.queryByText('Solución revelada')).not.toBeInTheDocument()
  })
})
