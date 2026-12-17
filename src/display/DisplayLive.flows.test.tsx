import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { seatStore } from '../seat/seatStore'
import { FakeEventSource } from '../test/FakeEventSource'
import { apiError } from '../test/handlers'
import { renderRoute } from '../test/render'
import { server } from '../test/server'
import DisplayLive, { STAGE_SETTLE_MS } from './DisplayLive'
import { MOMENT_READY_MS } from './TapeMoment'
import { sound } from './sound'

const api = (path: string) => `${config.apiBaseUrl}${path}`
const stage = {
  id: 's1',
  number: 1,
  title: 'La llamada',
  totalStages: 3,
  challenge: { type: 'question', text: '¿Desde dónde se llamó?' },
  hints: [{ id: 'h1', number: 1, text: 'Mira la hora.', revealed: true }],
  solution: 'Desde la estación',
}
const investigation = { id: 'inv-1', caseId: 'case-1', status: 'ONGOING', startedAt: 'x', accusationAttemptsLeft: 2, currentStage: stage }

function serve(over: { state?: object | number; board?: object | number } = {}) {
  const { state = investigation, board = { generalNotes: [{ id: 'g1', text: 'Nota global' }], characterNotes: [] } } = over
  server.use(
    http.get(api('/v1/api/investigations/inv-1'), () => (typeof state === 'number' ? apiError(state, 'X') : HttpResponse.json(state))),
    http.get(api('/v1/api/investigations/inv-1/board'), () => (typeof board === 'number' ? apiError(board, 'X') : HttpResponse.json(board))),
    http.get(api('/v1/api/cases/:caseId/characters'), () => HttpResponse.json([{ id: 'c1', name: 'Ana', imageUrl: 'a.png' }])),
  )
}

const mount = () => renderRoute(<DisplayLive />, { path: '/display/inv-1', route: '/display/:investigationId' })
const emit = (type: string, extra: object = {}) => act(() => FakeEventSource.last.emit(type, { type, payload: {}, replayed: false, ...extra }))
const key = (k: string, init: KeyboardEventInit = {}) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: k, ...init })))

function media(match: (query: string) => boolean) {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({ ...original(query), matches: match(query) })) as typeof window.matchMedia
  return () => void (window.matchMedia = original)
}

async function ready() {
  mount()
  await screen.findByText('¿Desde dónde se llamó?')
  await screen.findByRole('button', { name: 'Ver las notas de Ana' })
  fireEvent.click(screen.getByRole('button', { name: 'Seguir sin sonido' }))
}

describe('DisplayLive flows', () => {
  let restore = () => undefined as void
  beforeEach(() => {
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
    sound.reset()
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DISPLAY' })
    restore = () => undefined
  })
  afterEach(() => {
    restore()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('after the sound question, focus rests on the selected view tab', async () => {
    serve()
    await ready()
    expect(screen.getByRole('tab', { name: /Corcho/ })).toHaveFocus()
  })

  it('shows the controller legend until the first input, then hides it', async () => {
    serve()
    await ready()
    expect(screen.getByText(/Con el mando/)).toBeInTheDocument()
    fireEvent.pointerDown(window)
    await waitFor(() => expect(screen.queryByText(/Con el mando/)).not.toBeInTheDocument())
  })

  it('shows general notes from the board', async () => {
    serve()
    await ready()
    expect(await screen.findByText('Nota global')).toBeInTheDocument()
  })

  it('ignores number keys typed into a field or with a modifier, and numbers beyond the views', async () => {
    serve()
    await ready()
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    fireEvent.keyDown(input, { key: '2' })
    expect(screen.getByRole('tab', { name: /Corcho/ })).toHaveAttribute('aria-selected', 'true')
    key('2', { ctrlKey: true })
    key('4')
    expect(screen.getByRole('tab', { name: /Corcho/ })).toHaveAttribute('aria-selected', 'true')
    input.remove()
  })

  it('a live hint arrives as a text from the Comisario on the phone, with the message tone; held and replayed hints stay quiet', async () => {
    const play = vi.spyOn(sound, 'play')
    let state: object = investigation
    serve()
    server.use(http.get(api('/v1/api/investigations/inv-1'), () => HttpResponse.json(state)))
    await ready()
    // The hint held on load is already read: no banner, no wake.
    expect(screen.queryByRole('button', { name: /Mensajes\s*Comisario/ })).not.toBeInTheDocument()
    emit('stage.hintRevealed', { replayed: true })
    expect(screen.queryByRole('button', { name: /Mensajes\s*Comisario/ })).not.toBeInTheDocument()
    expect(play).not.toHaveBeenCalledWith('message')
    state = { ...investigation, currentStage: { ...stage, hints: [...stage.hints, { id: 'h2', number: 2, text: 'Cuenta los pasos.', revealed: true }] } }
    emit('stage.hintRevealed')
    expect(await screen.findByRole('button', { name: /Mensajes\s*Comisario\s*Cuenta los pasos\./ })).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('message')
    expect(screen.queryByText('Pista 2')).not.toBeInTheDocument()
  })

  it('a revealed solution plays its tape moment with the walkthrough, which can be closed', async () => {
    serve({ state: { ...investigation, currentStage: { ...stage, walkthrough: 'La llamada entró a las 3:12.' } } })
    await ready()
    emit('stage.solutionRevealed')
    expect(await screen.findByText('Solución · Etapa 1 de 3')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Cómo se llega' })).toHaveTextContent('La llamada entró a las 3:12.')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar · OK' }))
    await waitFor(() => expect(screen.queryByText('Solución · Etapa 1 de 3')).not.toBeInTheDocument())
  })

  it('a new stage tears the tape open on it once it is read', async () => {
    serve()
    await ready()
    server.use(http.get(api('/v1/api/investigations/inv-1'), () => HttpResponse.json({ ...investigation, currentStage: { ...stage, id: 's2', number: 2, title: 'Nueva etapa' } })))
    emit('stage.unlocked')
    expect(await screen.findByText('Etapa 2 de 3 desbloqueada: Nueva etapa')).toBeInTheDocument()
    expect(screen.getByText('02')).toBeInTheDocument()
  })

  it('keeps showing the old stage while the new one waits for its tape moment', async () => {
    serve()
    await ready()
    // Someone just used the controller: the moment is held back for a while, the new stage is already read.
    fireEvent.keyDown(window, { key: 'x' })
    server.use(http.get(api('/v1/api/investigations/inv-1'), () => HttpResponse.json({ ...investigation, currentStage: { ...stage, id: 's2', number: 2, title: 'Nueva etapa' } })))
    emit('stage.unlocked')
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(document.querySelector('.band__title')).toHaveTextContent('La llamada')
    expect(screen.queryByText('Etapa 2 de 3 desbloqueada: Nueva etapa')).not.toBeInTheDocument()
  })

  it('a new stage moves to the evidences view once its tape is across the wall, not before', async () => {
    serve()
    await ready()
    vi.useFakeTimers({ now: Date.now() + 60_000, shouldAdvanceTime: true })
    server.use(http.get(api('/v1/api/investigations/inv-1'), () => HttpResponse.json({ ...investigation, currentStage: { ...stage, id: 's2', number: 2, title: 'Nueva etapa' } })))
    emit('stage.unlocked')
    await screen.findByText('Etapa 2 de 3 desbloqueada: Nueva etapa')
    const tab = screen.getByRole('tab', { name: /Pruebas/ })
    expect(tab).toHaveAttribute('aria-selected', 'false')
    expect(document.querySelector('.band__title')).toHaveTextContent('La llamada')
    await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'), { timeout: 3000 })
    expect(document.querySelector('.band__title')).toHaveTextContent('Nueva etapa')
    expect(document.querySelector('.moment--unlock')).toBeInTheDocument()
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'view-tab-evidences')
  })

  it('plays the message tone for a live phone event once sound is on; notes are voiced by the desk, not by the event', async () => {
    let started = 0
    const node = (extra: object = {}): Record<string, unknown> => ({ connect: (to: unknown) => to ?? node(), ...extra })
    vi.stubGlobal(
      'AudioContext',
      class {
        currentTime = 0
        sampleRate = 8000
        destination = node()
        resume() { return Promise.resolve() }
        createDynamicsCompressor() { return node({ threshold: {}, ratio: {}, attack: {} }) }
        createGain() { return node({ gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} } }) }
        createOscillator() { return node({ frequency: { setValueAtTime() {} }, start: () => started++, stop() {} }) }
      },
    )
    serve()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    fireEvent.click(screen.getByRole('button', { name: 'Activar el sonido' }))
    emit('board.noteAdded')
    emit('member.joined')
    expect(started).toBe(0)
    emit('phone.messageReceived')
    expect(started).toBeGreaterThan(0)
  })

  describe('a phone event after a stage unlock', () => {
    const slowState = (release: Promise<void>) =>
      server.use(
        http.get(api('/v1/api/investigations/inv-1'), async () => {
          await release
          return HttpResponse.json({ ...investigation, currentStage: { ...stage, number: 2, title: 'Nueva etapa' } })
        }),
      )

    it('waits for the new stage to be read, so the phone never gets ahead of it', async () => {
      serve()
      await ready()
      const play = vi.spyOn(sound, 'play')
      let release = () => undefined as void
      slowState(new Promise<void>((resolve) => (release = resolve)))
      emit('stage.unlocked')
      emit('phone.messageReceived')
      expect(play).not.toHaveBeenCalledWith('message')
      release()
      // The tone also waits for the unlock moment (here skipped: the stage never changed in this fixture).
      await waitFor(() => expect(play).toHaveBeenCalledWith('message'), { timeout: MOMENT_READY_MS + 2500 })
    })

    it('never waits longer than the settle time when the stage cannot be read', async () => {
      serve()
      await ready()
      const play = vi.spyOn(sound, 'play')
      slowState(new Promise<void>(() => undefined))
      emit('stage.unlocked')
      emit('phone.messageReceived')
      expect(play).not.toHaveBeenCalledWith('message')
      await waitFor(() => expect(play).toHaveBeenCalledWith('message'), { timeout: STAGE_SETTLE_MS + MOMENT_READY_MS + 2500 })
    })

    it('plays at once when no stage change is pending', async () => {
      serve()
      await ready()
      const play = vi.spyOn(sound, 'play')
      emit('phone.messageReceived')
      expect(play).toHaveBeenCalledWith('message')
    })
  })

  it('closes the wall with the result: solved by default, or no attempts left', async () => {
    serve({ state: { ...investigation, accusationAttemptsLeft: 0 } })
    await ready()
    emit('investigation.ended')
    expect(await screen.findByText('Caso sin resolver')).toBeInTheDocument()
    expect(screen.getByText('Cayó, pero no gracias a vosotros.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Caso sin resolver' })).toBeInTheDocument()
  })

  it('lets the board be read again after an error', async () => {
    serve({ board: 500 })
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    expect(await screen.findByText('No se ha podido leer el tablero.')).toBeInTheDocument()
    serve()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a colgar el corcho' }))
    expect(await screen.findByRole('button', { name: 'Ver las notas de Ana' })).toBeInTheDocument()
  })

  it('offers a retry when the investigation cannot be read', async () => {
    serve({ state: 500 })
    mount()
    expect(await screen.findByText('Tu mesa no responde')).toBeInTheDocument()
    serve()
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('¿Desde dónde se llamó?')).toBeInTheDocument()
  })

  it('"another code" after a replaced display forgets the seat', async () => {
    serve()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    act(() => FakeEventSource.last.open())
    serve({ state: 401 })
    act(() => FakeEventSource.last.fail(true))
    await userEvent.click(await screen.findByRole('link', { name: 'Meter otro código' }))
    expect(seatStore.get('inv-1', 'DISPLAY')).toBeUndefined()
  })

  it('on a phone-size screen the desk is compact and the phone is a floating button; on a wide one the phone sits on the desk', async () => {
    restore = media((q) => /max-width:\s*899px/.test(q))
    serve()
    await ready()
    expect(document.querySelector('.dk-desk')).toHaveClass('dk-desk--compact')
    expect(screen.getByRole('button', { name: 'Abrir el teléfono' })).toBeInTheDocument()
  })

  it('shows the phone on the desk on a wide screen', async () => {
    serve()
    await ready()
    expect(document.querySelector('.dk-desk')).not.toHaveClass('dk-desk--compact')
    expect(screen.getByRole('region', { name: 'Teléfono de la investigación' })).toBeInTheDocument()
  })
})
