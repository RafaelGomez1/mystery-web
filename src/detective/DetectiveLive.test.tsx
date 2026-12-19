import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seatStore } from '../seat/seatStore'
import DetectiveLive from './DetectiveLive'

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
  currentStage: {
    id: 's1',
    number: 1,
    title: 'La llamada',
    totalStages: 3,
    challenge: { type: 'question', text: '¿Desde dónde se llamó?' },
    hints: [{ id: 'h1', number: 1, text: 'Mira la hora.', revealed: true }],
  },
}

function routes(status = 200, current: object = state) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/investigations/inv-1?seat=detective')) return new Response(JSON.stringify(current), { status })
      if (url.includes('/characters')) return new Response(JSON.stringify([{ id: 'c1', name: 'Ana Ruiz', imageUrl: 'a.png' }]))
      if (url.includes('/evidences')) return new Response('[]')
      return new Response('{}', { status: 404 })
    }),
  )
}

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/detective/inv-1']}>
        <Routes>
          <Route path="/detective/:investigationId" element={<DetectiveLive />} />
          <Route path="/join" element={<p>unirse</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const phone = () => {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({ ...original(query), matches: !/min-width:\s*768px/.test(query) && original(query).matches })) as typeof window.matchMedia
  return () => {
    window.matchMedia = original
  }
}

describe('DetectiveLive', () => {
  let restore = () => undefined as void
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DETECTIVE', name: 'Lince Astuto' })
    restore = () => undefined
  })
  afterEach(() => {
    restore()
    vi.unstubAllGlobals()
  })

  it('sends someone without a detective seat to join', async () => {
    seatStore.clear()
    routes()
    mount()
    expect(await screen.findByText('unirse')).toBeInTheDocument()
  })

  it('shows revealed hints and never a total, and names the detective', async () => {
    routes()
    mount()
    expect(await screen.findByText('Mira la hora.')).toBeInTheDocument()
    expect(screen.getByText('Detective Lince Astuto')).toBeInTheDocument()
    expect(screen.queryByText(/de \d+ reveladas/)).not.toBeInTheDocument()
  })

  const intro = (phase: 'NOT_STARTED' | 'STARTED') => ({ ...state, currentStage: { kind: 'INTRO', id: 's0', title: 'La última noche de Elvira', phase } })

  it('waits on one card before the scene starts: no tabs, no case file', async () => {
    routes(200, intro('NOT_STARTED'))
    mount()
    expect(await screen.findByRole('heading', { name: 'Espera la señal' })).toBeInTheDocument()
    expect(screen.getByText('La última noche de Elvira')).toBeInTheDocument()
    expect(screen.getByText(/El inspector empezará cuando estéis todos/)).toBeInTheDocument()
    expect(screen.getByText('Detective Lince Astuto')).toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.queryByText('Mira la hora.')).not.toBeInTheDocument()
    expect(screen.queryByText(/Cuando termine/)).not.toBeInTheDocument()
  })

  it('says to look at the board while the scene plays, announced through one status region', async () => {
    routes(200, intro('NOT_STARTED'))
    mount()
    await screen.findByRole('heading', { name: 'Espera la señal' })
    routes(200, intro('STARTED'))
    act(() => FakeEventSource.instances[0].emit('investigation.introStarted'))
    const heading = await screen.findByRole('heading', { name: 'Mira el tablero' })
    expect(heading.closest('[role="status"]')).toHaveTextContent('Cuando termine, la etapa 1 llegará a este móvil.')
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('lands on the card when joining while the scene plays', async () => {
    routes(200, intro('STARTED'))
    mount()
    expect(await screen.findByRole('heading', { name: 'Mira el tablero' })).toBeInTheDocument()
  })

  it('moves to stage 1 when it unlocks, with a plain tape strip and no trace of the scene', async () => {
    routes(200, intro('STARTED'))
    mount()
    await screen.findByRole('heading', { name: 'Mira el tablero' })
    routes()
    act(() => FakeEventSource.instances[0].emit('stage.unlocked'))
    expect(await screen.findByText('Mira la hora.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Pruebas/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Mira el tablero' })).not.toBeInTheDocument()
    expect(await screen.findByText('Etapa 1 desbloqueada')).toBeInTheDocument()
    expect(screen.queryByText(/cerrada|La última noche de Elvira/)).not.toBeInTheDocument()
  })

  it('puts a new dot on the Evidencias tab when a hint arrives elsewhere, and clears it on visit', async () => {
    restore = phone()
    routes()
    mount()
    await screen.findByText('Mira la hora.')
    await userEvent.click(screen.getByRole('tab', { name: /Sospechosos/ }))
    act(() => FakeEventSource.instances[0].emit('stage.hintRevealed'))
    expect(await screen.findByText('Pruebas nuevas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /Pruebas/ }))
    expect(screen.queryByText('Pruebas nuevas')).not.toBeInTheDocument()
  })

  it('stays silent for a replayed event: no dot, no announcement, no stamp', async () => {
    restore = phone()
    routes()
    mount()
    await screen.findByText('Mira la hora.')
    await userEvent.click(screen.getByRole('tab', { name: /Sospechosos/ }))
    act(() => {
      FakeEventSource.instances[0].emit('stage.hintRevealed', { replayed: true })
      FakeEventSource.instances[0].emit('accusation.failed', { replayed: true, payload: { characterId: 'c1' } })
    })
    expect(screen.queryByText('Pruebas nuevas')).not.toBeInTheDocument()
    expect(screen.queryByText('Inocente')).not.toBeInTheDocument()
    expect(screen.queryByText('Nueva pista revelada.')).not.toBeInTheDocument()
  })

  it('stamps a wrong accusation with the accused character, without attempts left', async () => {
    routes()
    mount()
    await screen.findByText('Mira la hora.')
    await screen.findByText('Ana Ruiz')
    act(() => FakeEventSource.instances[0].emit('accusation.failed', { payload: { characterId: 'c1' } }))
    expect(await screen.findByText('Inocente')).toBeInTheDocument()
    expect(screen.getByText(/Ana Ruiz tiene coartada/)).toBeInTheDocument()
    expect(screen.queryByText(/intentos/)).not.toBeInTheDocument()
  })

  it('shows the abandoned message when the investigation was canceled, and when the seat gets a 401', async () => {
    routes()
    const first = mount()
    await screen.findByText('Mira la hora.')
    act(() => FakeEventSource.instances[0].emit('investigation.canceled'))
    expect(await screen.findByText('Investigación archivada')).toBeInTheDocument()
    first.unmount()

    routes(401)
    mount()
    expect(await screen.findByText('Investigación archivada')).toBeInTheDocument()
  })

  it('ends with a closed case and no culprit', async () => {
    routes()
    mount()
    await screen.findByText('Mira la hora.')
    act(() => FakeEventSource.instances[0].emit('investigation.ended'))
    expect(await screen.findByRole('heading', { name: 'Fin de las diligencias' })).toBeInTheDocument()
  })
})
