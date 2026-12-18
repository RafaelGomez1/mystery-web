import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seatStore } from '../seat/seatStore'
import { arrival } from './arrival'
import DisplayLive from './DisplayLive'
import { sound } from './sound'

class FakeEventSource {
  static instances: FakeEventSource[] = []
  static CLOSED = 2
  readyState = 1
  listeners = new Map<string, (e: MessageEvent<string>) => void>()
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor() {
    FakeEventSource.instances.push(this)
  }
  addEventListener(type: string, fn: (e: MessageEvent<string>) => void) {
    this.listeners.set(type, fn)
  }
  close() {
    this.readyState = 2
  }
  emit(type: string, data: object = {}) {
    this.listeners.get(type)?.({ data: JSON.stringify({ type, payload: {}, replayed: false, ...data }) } as MessageEvent<string>)
  }
}

const state = {
  id: 'inv-1',
  caseId: 'case-1',
  status: 'ONGOING',
  startedAt: '2026-12-06T10:00:00Z',
  accusationAttemptsLeft: 3,
  currentStage: {
    id: 's1',
    number: 1,
    title: 'La llamada',
    totalStages: 3,
    challenge: { type: 'question', text: '¿Desde dónde se llamó?' },
    hints: [{ id: 'h1', number: 1, text: 'Mira la hora.', revealed: true }, { id: 'h2', number: 2, text: 'Segunda.', revealed: false }],
    solutionRevealed: false,
  },
}

function routes(overrides: Record<string, () => Response> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      for (const [part, make] of Object.entries(overrides)) if (url.includes(part)) return make()
      if (url.endsWith('/investigations/inv-1?seat=display')) return new Response(JSON.stringify(state))
      if (url.includes('/characters')) return new Response(JSON.stringify([{ id: 'c1', name: 'Ana', imageUrl: 'a.png' }]))
      if (url.includes('/board')) return new Response(JSON.stringify({ generalNotes: [], characterNotes: [] }))
      if (url.includes('/members')) {
        return new Response(JSON.stringify([
          { id: 'l', investigationId: 'inv-1', role: 'LEAD', registeredAt: 'x' },
          { id: 'd', investigationId: 'inv-1', role: 'DISPLAY', registeredAt: 'x' },
          { id: 'x', investigationId: 'inv-1', role: 'DETECTIVE', name: 'Lince', registeredAt: 'x' },
        ]))
      }
      if (url.includes('/phone')) return new Response(JSON.stringify({ entries: [] }))
      return new Response('{}', { status: 404 })
    }),
  )
}

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/display/inv-1']}>
        <Routes>
          <Route path="/display/join" element={<p>join page</p>} />
          <Route path="/display/:investigationId" element={<DisplayLive />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const stream = () => FakeEventSource.instances[0]

describe('DisplayLive', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    sound.reset()
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DISPLAY' })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sends a browser without a display seat to the join page (a Lead seat does not count)', async () => {
    seatStore.clear()
    seatStore.save({ investigationId: 'inv-1', memberId: 'm', role: 'LEAD' })
    routes()
    mount()
    expect(await screen.findByText('join page')).toBeInTheDocument()
  })

  it('shows the stage question, the hint count and detectives counted with the Lead', async () => {
    routes()
    mount()
    expect(await screen.findByText('¿Desde dónde se llamó?')).toBeInTheDocument()
    expect(screen.getByText('La llamada')).toBeInTheDocument()
    expect(screen.getByText('Etapa 1 de 3')).toBeInTheDocument()
    expect(screen.getByText('Pistas: 1 de 3'.replace('3', '2'))).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Detectives de servicio.*2 de servicio/ })).toBeInTheDocument()
  })

  it('does not crash on the intro stage and moves on to stage 1 when it unlocks', async () => {
    let current: object = { ...state, currentStage: { kind: 'INTRO', id: 's0', title: 'La escena inicial', phase: 'NOT_STARTED' } }
    routes({ '/investigations/inv-1?seat=display': () => new Response(JSON.stringify(current)) })
    mount()
    expect(await screen.findByRole('img', { name: /Detectives de servicio/ })).toBeInTheDocument()
    expect(screen.queryByText(/Etapa 1 de 3/)).not.toBeInTheDocument()
    current = state
    act(() => stream().emit('stage.unlocked'))
    expect(await screen.findByText('Etapa 1 de 3')).toBeInTheDocument()
  })

  it('asks for the sound first, and any key turns it on', async () => {
    routes()
    mount()
    expect(await screen.findByRole('dialog', { name: '¿Con sonido?' })).toBeInTheDocument()
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('a number key takes focus to its tab from anywhere, but not from under an open character', async () => {
    routes()
    mount()
    await screen.findByRole('dialog', { name: '¿Con sonido?' })
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' })))
    const card = await screen.findByRole('button', { name: 'Ver las notas de Ana' })
    card.focus()
    await userEvent.keyboard('2')
    const proofs = screen.getByRole('tab', { name: /Pruebas/ })
    expect(proofs).toHaveAttribute('aria-selected', 'true')
    expect(proofs).toHaveFocus()
    await userEvent.keyboard('1')
    expect(screen.getByRole('tab', { name: /Corcho/ })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Ver las notas de Ana' }))
    await userEvent.keyboard('1')
    expect(screen.getByRole('button', { name: 'Volver al corcho' })).toHaveFocus()
    await userEvent.keyboard('2')
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveFocus()
  })

  it('plays the teletype arrival straight after a join, once the sound question is answered', async () => {
    arrival.mark()
    routes()
    mount()
    expect(await screen.findByRole('dialog', { name: '¿Con sonido?' })).toBeInTheDocument()
    expect(document.querySelector('.teletype')).toBeInTheDocument()
    expect(arrival.peek()).toBe(false)
    expect(screen.queryByText('Tablero conectado.')).not.toBeInTheDocument()
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' })))
    expect(screen.getByText('Tablero conectado.')).toBeInTheDocument()
    expect(await screen.findByText('La llamada', { selector: '.teletype__value' })).toBeInTheDocument()
    // Keys do nothing under it: the wall opens where it would have, with focus ready for the remote.
    await userEvent.keyboard('2{ArrowRight}{Escape}')
    expect(document.querySelector('.teletype')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('.teletype')).toBeNull(), { timeout: 8000 })
    const board = screen.getByRole('tab', { name: /Corcho/ })
    expect(board).toHaveAttribute('aria-selected', 'true')
    expect(board).toHaveFocus()
    await userEvent.keyboard('2')
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveFocus()
  }, 12_000)

  it('opens straight on the wall on a refresh (no arrival)', async () => {
    routes()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    expect(document.querySelector('.teletype')).toBeNull()
  })

  it('switches views with the number keys and the nav', async () => {
    routes()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' })))
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toHaveAttribute('aria-selected', 'true')
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' })))
    expect(screen.getByRole('tab', { name: /Corcho/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the abandoned screen on the canceled event and does not call it a replaced display', async () => {
    routes()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    act(() => stream().onopen?.())
    act(() => stream().emit('investigation.canceled'))
    expect(await screen.findByText('Caso cerrado')).toBeInTheDocument()
    expect(screen.queryByText('Tablero relevado del servicio')).not.toBeInTheDocument()
  })

  it('shows the abandoned screen when the seat read answers 401 (a canceled case after a reload)', async () => {
    routes({ '/investigations/inv-1': () => new Response('{"code":"UNAUTHORIZED"}', { status: 401 }) })
    mount()
    expect(await screen.findByText('Caso cerrado')).toBeInTheDocument()
  })

  it('shows "this display was replaced" when the stream closes and the seat read answers 401', async () => {
    routes()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    act(() => stream().onopen?.())
    vi.mocked(fetch).mockImplementation(async () => new Response('{"code":"UNAUTHORIZED"}', { status: 401 }))
    act(() => {
      stream().readyState = 2
      stream().onerror?.()
    })
    expect(await screen.findByText('Tablero relevado del servicio')).toBeInTheDocument()
  })

  it('keeps the wall and reconnects when the stream drops but the seat is still valid (network blip)', async () => {
    routes()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    act(() => stream().onopen?.())
    act(() => {
      stream().readyState = 2
      stream().onerror?.()
    })
    expect(await screen.findByText('Reconectando…')).toBeInTheDocument()
    expect(screen.queryByText('Tablero relevado del servicio')).not.toBeInTheDocument()
    expect(screen.getByText('¿Desde dónde se llamó?')).toBeInTheDocument()
  })

  it('shows the closing banner once the investigation has ended', async () => {
    routes()
    mount()
    await screen.findByText('¿Desde dónde se llamó?')
    act(() => stream().onopen?.())
    act(() => stream().emit('investigation.ended'))
    expect(await screen.findAllByText('Caso cerrado')).not.toHaveLength(0)
    expect(screen.getByText('Habéis resuelto el caso.')).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Corcho de la investigación' })).toBeInTheDocument()
    expect(screen.queryByText('Sin conexión')).not.toBeInTheDocument()
  })

  describe('leaving a finished case', () => {
    const finish = async () => {
      routes()
      mount()
      await screen.findByText('¿Desde dónde se llamó?')
      fireEvent.click(await screen.findByRole('button', { name: 'Seguir sin sonido' }))
      expect(screen.queryByRole('button', { name: 'Volver al inicio' })).not.toBeInTheDocument()
      act(() => stream().onopen?.())
      act(() => stream().emit('investigation.ended'))
      return screen.findByRole('button', { name: 'Volver al inicio' })
    }

    it('rests the remote on the way out, and cancelling stays on the case', async () => {
      const button = await finish()
      expect(button).toHaveFocus()
      fireEvent.click(button)
      const dialog = screen.getByRole('dialog', { name: '¿Salir de este caso?' })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(seatStore.get('inv-1', 'DISPLAY')).toBeDefined()
    })

    it('gives up the seat and goes back to the join once confirmed', async () => {
      fireEvent.click(await finish())
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Salir' }))
      expect(await screen.findByText('join page')).toBeInTheDocument()
      expect(seatStore.get('inv-1', 'DISPLAY')).toBeUndefined()
    })
  })

  describe('when the network comes back after the seat has expired', () => {
    const unauthorized = () => new Response('{"code":"UNAUTHORIZED"}', { status: 401 })
    const reconnect = async () => {
      vi.mocked(fetch).mockClear()
      vi.mocked(fetch).mockImplementation(async () => unauthorized())
      act(() => onlineManager.setOnline(false))
      act(() => onlineManager.setOnline(true))
      await waitFor(() => expect(fetch).toHaveBeenCalled())
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    }
    afterEach(() => onlineManager.setOnline(true))

    it('keeps the end of the case that is already on the wall', async () => {
      routes({
        '/investigations/inv-1?seat=display': () => new Response(JSON.stringify({ ...state, status: 'FINISHED', accusationStartedAt: 'x' })),
        '/culprit': () => new Response(JSON.stringify({ culprit: { id: 'c1', name: 'Ana' }, walkthrough: 'Fue Ana, con el candelabro.' })),
      })
      mount()
      await screen.findByText('Fue Ana, con el candelabro.')
      await reconnect()
      expect(screen.getByText('Fue Ana, con el candelabro.')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Meter otro código' })).not.toBeInTheDocument()
    })

    it('keeps the end of the case when the stream drops before saying it ended', async () => {
      routes({
        '/investigations/inv-1?seat=display': () => new Response(JSON.stringify({ ...state, status: 'FINISHED', accusationStartedAt: 'x' })),
        '/culprit': () => new Response(JSON.stringify({ culprit: { id: 'c1', name: 'Ana' }, walkthrough: 'Fue Ana, con el candelabro.' })),
      })
      mount()
      await screen.findByText('Fue Ana, con el candelabro.')
      act(() => stream().onopen?.())
      vi.mocked(fetch).mockImplementation(async () => unauthorized())
      vi.mocked(fetch).mockClear()
      await act(async () => {
        stream().readyState = 2
        stream().onerror?.()
      })
      await waitFor(() => expect(fetch).toHaveBeenCalled())
      expect(screen.getByText('Fue Ana, con el candelabro.')).toBeInTheDocument()
      // nothing is left to receive: the lost stream is not reported
      expect(screen.queryByText('Reconectando…')).not.toBeInTheDocument()
      expect(screen.queryByText('Sin conexión')).not.toBeInTheDocument()
    })

    it('keeps the board of a case closed before any accusation', async () => {
      routes({
        '/investigations/inv-1?seat=display': () => new Response(JSON.stringify({ ...state, status: 'FINISHED' })),
      })
      mount()
      await screen.findByRole('button', { name: 'Ver las notas de Ana' })
      await reconnect()
      expect(screen.getByRole('button', { name: 'Ver las notas de Ana' })).toBeInTheDocument()
      expect(screen.queryByText('No se ha podido leer el tablero.')).not.toBeInTheDocument()
    })

    it('closes the wall of a case that was still open', async () => {
      routes()
      mount()
      await screen.findByText('¿Desde dónde se llamó?')
      await reconnect()
      expect(await screen.findByRole('link', { name: 'Meter otro código' })).toHaveFocus()
    })
  })
})
