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
import DisplayLive from './DisplayLive'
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
    expect(screen.getByRole('tab', { name: /Tablero/ })).toHaveFocus()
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
    expect(screen.getByRole('tab', { name: /Tablero/ })).toHaveAttribute('aria-selected', 'true')
    key('2', { ctrlKey: true })
    key('3')
    expect(screen.getByRole('tab', { name: /Tablero/ })).toHaveAttribute('aria-selected', 'true')
    input.remove()
  })

  it('shows a hint takeover for a live hint event, which can be closed, and ignores a replayed one', async () => {
    serve()
    await ready()
    vi.useFakeTimers({ now: Date.now() + 60_000, shouldAdvanceTime: true })
    emit('stage.hintRevealed', { replayed: true })
    expect(screen.queryByText('Pista 1')).not.toBeInTheDocument()
    emit('stage.hintRevealed')
    expect(screen.getByText('Pista 1')).toBeInTheDocument()
    expect(screen.getByText('Mira la hora.', { selector: '.takeover__text' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByText('Pista 1')).not.toBeInTheDocument()
  })

  it('a new stage moves to the evidences view', async () => {
    serve()
    await ready()
    vi.useFakeTimers({ now: Date.now() + 60_000, shouldAdvanceTime: true })
    emit('stage.unlocked')
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'view-tab-evidences')
  })

  it('plays the cue for a live event once sound is on, and a phone event does not break the dock', async () => {
    const plays: string[] = []
    vi.stubGlobal('Audio', class { volume = 1; constructor(src: string) { plays.push(src) } addEventListener() {} play() { return Promise.resolve() } })
    serve()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    fireEvent.click(screen.getByRole('button', { name: 'Activar el sonido' }))
    emit('board.noteAdded')
    emit('phone.messageReceived')
    emit('member.joined')
    expect(plays).toEqual(['/sounds/pin.mp3', '/sounds/buzz.mp3'])
  })

  it('closes the wall with the result: solved by default, or no attempts left', async () => {
    serve({ state: { ...investigation, accusationAttemptsLeft: 0 } })
    await ready()
    emit('investigation.ended')
    expect(await screen.findByText('Caso sin resolver')).toBeInTheDocument()
    expect(screen.getByText('Se han gastado todos los intentos.')).toBeInTheDocument()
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
    expect(await screen.findByText('No hemos podido abrir la mesa de investigación')).toBeInTheDocument()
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
    await userEvent.click(await screen.findByRole('link', { name: 'Introducir otro código' }))
    expect(seatStore.get('inv-1')).toBeUndefined()
  })

  it('on a phone-size screen the board is compact and the phone dock starts closed; on a wide one it is open', async () => {
    restore = media((q) => /max-width:\s*899px/.test(q))
    serve()
    await ready()
    expect(document.querySelector('.wall')).toHaveClass('wall--compact')
    const head = screen.getByRole('button', { name: /Teléfono/ })
    expect(head).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens the phone dock by default on a wide screen', async () => {
    restore = media((q) => /min-width:\s*1100px/.test(q))
    serve()
    await ready()
    expect(screen.getByRole('button', { name: /Teléfono/ })).toHaveAttribute('aria-expanded', 'true')
  })
})
