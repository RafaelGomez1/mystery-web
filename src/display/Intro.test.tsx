import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seatStore } from '../seat/seatStore'
import { arrival } from './arrival'
import DisplayLive from './DisplayLive'
import { FINISH_RETRY_MS } from './IntroFilm'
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
const stream = () => FakeEventSource.instances[0]

const stage1 = {
  id: 's1',
  number: 1,
  title: 'La llamada',
  totalStages: 3,
  challenge: { type: 'question', text: '¿Desde dónde se llamó?' },
  hints: [],
  solutionRevealed: false,
}
const intro = (phase: 'NOT_STARTED' | 'STARTED') => ({ kind: 'INTRO', id: 's0', title: 'El último tren a Chamartín', phase })
const base = { id: 'inv-1', caseId: 'case-1', status: 'ONGOING', startedAt: '2026-12-06T10:00:00Z', accusationAttemptsLeft: 3 }

const lead = { id: 'l', investigationId: 'inv-1', role: 'LEAD', registeredAt: 'x' }
const display = { id: 'd', investigationId: 'inv-1', role: 'DISPLAY', registeredAt: 'x' }
const zorro = { id: 'z', investigationId: 'inv-1', role: 'DETECTIVE', name: 'Zorro Veloz', registeredAt: 'x' }
const lince = { id: 'x', investigationId: 'inv-1', role: 'DETECTIVE', name: 'Lince Astuto', registeredAt: 'x' }

type World = { stage: object; members: object[]; intro: () => Response; finish: () => Response }
let world: World
let finishCalls: number
let introReads: number

function install(overrides: Partial<World> = {}) {
  finishCalls = 0
  introReads = 0
  world = {
    stage: intro('NOT_STARTED'),
    members: [lead, display],
    intro: () => new Response(JSON.stringify({ phase: 'STARTED', url: 'https://cdn.test/film-1.mp4' })),
    finish: () => new Response(null, { status: 204 }),
    ...overrides,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/intro/finish')) {
        finishCalls++
        return world.finish()
      }
      if (url.includes('/intro?')) {
        introReads++
        return world.intro()
      }
      if (url.endsWith('/investigations/inv-1?seat=display')) return new Response(JSON.stringify({ ...base, currentStage: world.stage }))
      if (url.includes('/characters')) return new Response(JSON.stringify([{ id: 'c1', name: 'Ana', imageUrl: 'a.png' }]))
      if (url.includes('/board')) return new Response(JSON.stringify({ generalNotes: [], characterNotes: [] }))
      if (url.includes('/members')) return new Response(JSON.stringify(world.members))
      if (url.includes('/phone')) return new Response(JSON.stringify({ entries: [] }))
      if (url.includes('/evidences')) return new Response(JSON.stringify([]))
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

const answerGate = async (withSound = true) => {
  await screen.findByRole('dialog', { name: '¿Con sonido?' })
  await userEvent.click(screen.getByRole('button', { name: withSound ? 'Activar el sonido' : 'Seguir sin sonido' }))
}
const film = () => document.querySelector<HTMLVideoElement>('video')

let play: ReturnType<typeof vi.fn>

describe('Display, la escena inicial', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    sound.reset()
    arrival.clear()
    play = vi.fn(() => Promise.resolve())
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as never)
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DISPLAY' })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  describe('waiting room (NOT_STARTED)', () => {
    it('replaces the wall: the case, the wait, who is on duty; no tabs, board or phone', async () => {
      install({ members: [lead, display, zorro] })
      mount()
      await answerGate()
      expect(await screen.findByRole('heading', { level: 1, name: 'El último tren a Chamartín' })).toBeInTheDocument()
      expect(screen.getByText('Central de investigación · Caso abierto')).toBeInTheDocument()
      expect(screen.getByText('Esperando la señal del inspector.')).toBeInTheDocument()
      expect(screen.getByText('La escena inicial empieza aquí, con sonido.')).toBeInTheDocument()
      expect(await screen.findByText('2 de servicio')).toBeInTheDocument()
      expect(screen.getByText('Inspector')).toBeInTheDocument()
      expect(screen.getByText('Zorro Veloz')).toBeInTheDocument()
      expect(screen.queryByText('Escanead el pase del inspector para entrar')).not.toBeInTheDocument()
      expect(screen.queryByRole('tab')).not.toBeInTheDocument()
      expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument()
      expect(document.querySelector('.phone, .display__dock')).toBeNull()
      expect(screen.getByRole('status', { name: '' }) ?? true).toBeTruthy()
    })

    it('asks the sound question first, then rests focus on the sound button', async () => {
      install()
      mount()
      expect(await screen.findByRole('dialog', { name: '¿Con sonido?' })).toBeInTheDocument()
      await userEvent.keyboard('a')
      const button = await screen.findByRole('button', { name: /Sonido/ })
      await waitFor(() => expect(button).toHaveFocus())
    })

    it('invites the room in while no detective has come, and marks a newcomer live', async () => {
      install()
      mount()
      await answerGate()
      expect(await screen.findByText('Escanead el pase del inspector para entrar')).toBeInTheDocument()
      expect(screen.getByText('1 de servicio')).toBeInTheDocument()
      world.members = [lead, display, zorro]
      act(() => stream().emit('member.joined'))
      expect(await screen.findByText('Zorro Veloz')).toBeInTheDocument()
      expect(screen.getByText('Recién llegado')).toBeInTheDocument()
      expect(screen.getByText('2 de servicio')).toBeInTheDocument()
      expect(screen.queryByText('Escanead el pase del inspector para entrar')).not.toBeInTheDocument()
      world.members = [lead, display, zorro, lince]
      act(() => stream().emit('member.joined'))
      expect(await screen.findByText('3 de servicio')).toBeInTheDocument()
      world.members = [lead, display, lince]
      act(() => stream().emit('member.removed'))
      await waitFor(() => expect(screen.queryByText('Zorro Veloz')).not.toBeInTheDocument())
      expect(screen.getByText('2 de servicio')).toBeInTheDocument()
    })

    it('keeps the remote safe: number keys and Back do nothing, focus stays on the sound button', async () => {
      install()
      mount()
      await answerGate()
      const button = await screen.findByRole('button', { name: /Sonido/ })
      await waitFor(() => expect(button).toHaveFocus())
      await userEvent.keyboard('2{ArrowDown}{Escape}{ArrowLeft}')
      expect(screen.queryByRole('tab')).not.toBeInTheDocument()
      expect(button).toHaveFocus()
    })

    it('prints no stage number in the arrival teleprinter', async () => {
      arrival.mark()
      install({ members: [lead, display, zorro] })
      mount()
      await screen.findByRole('dialog', { name: '¿Con sonido?' })
      await userEvent.keyboard('a')
      expect(await screen.findByText('Tablero conectado.')).toBeInTheDocument()
      expect(document.querySelector('.teletype')?.textContent).not.toMatch(/etapa/i)
    })

    it('moves to the film when the Inspector starts it', async () => {
      install()
      mount()
      await answerGate()
      await screen.findByText('Esperando la señal del inspector.')
      world.stage = intro('STARTED')
      act(() => stream().emit('investigation.introStarted'))
      await waitFor(() => expect(film()).not.toBeNull())
      expect(screen.queryByText('Esperando la señal del inspector.')).not.toBeInTheDocument()
    })
  })

  describe('film (STARTED)', () => {
    beforeEach(() => install({ stage: intro('STARTED') }))

    it('plays the fresh url full screen with nothing over it and nothing focusable', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      expect(film()).toHaveAttribute('src', 'https://cdn.test/film-1.mp4')
      expect(film()).not.toHaveAttribute('controls')
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
      expect(film()!.muted).toBe(false)
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
      expect(screen.queryByRole('tab')).not.toBeInTheDocument()
      await userEvent.keyboard('2{Enter}{ArrowRight}{Escape}1')
      expect(film()).toHaveAttribute('src', 'https://cdn.test/film-1.mp4')
      expect(play).toHaveBeenCalledTimes(1)
    })

    it('does not start before the sound question is answered', async () => {
      mount()
      await screen.findByRole('dialog', { name: '¿Con sonido?' })
      await new Promise((r) => setTimeout(r, 50))
      expect(play).not.toHaveBeenCalled()
    })

    it('plays muted when the room carried on without sound, or muted it', async () => {
      mount()
      await answerGate(false)
      await waitFor(() => expect(play).toHaveBeenCalled())
      expect(film()!.muted).toBe(true)
    })

    it('never restarts for a replayed or repeated introStarted, even with a new url', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
      const reads = introReads
      world.intro = () => new Response(JSON.stringify({ phase: 'STARTED', url: 'https://cdn.test/film-2.mp4' }))
      act(() => stream().emit('investigation.introStarted', { replayed: true }))
      act(() => stream().emit('investigation.introStarted'))
      await waitFor(() => expect(introReads).toBeGreaterThan(reads))
      expect(film()).toHaveAttribute('src', 'https://cdn.test/film-1.mp4')
      expect(play).toHaveBeenCalledTimes(1)
    })

    it('shows "Todo listo" when play is refused, focused on Reproducir, and OK plays it', async () => {
      play.mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'))
      mount()
      await answerGate()
      const dialog = await screen.findByRole('dialog', { name: 'Todo listo' })
      expect(dialog).toHaveTextContent('Escena inicial')
      expect(dialog).toHaveTextContent('Pulsa OK en el mando.')
      const button = screen.getByRole('button', { name: 'Reproducir' })
      await waitFor(() => expect(button).toHaveFocus())
      await userEvent.keyboard('{Enter}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(play).toHaveBeenCalledTimes(2)
    })

    it('keeps the gate when the second play is refused too', async () => {
      play.mockRejectedValue(new DOMException('blocked', 'NotAllowedError'))
      mount()
      await answerGate()
      await screen.findByRole('dialog', { name: 'Todo listo' })
      await userEvent.click(screen.getByRole('button', { name: 'Reproducir' }))
      await waitFor(() => expect(play).toHaveBeenCalledTimes(2))
      expect(screen.getByRole('dialog', { name: 'Todo listo' })).toBeInTheDocument()
    })

    it('reads once more after an error and plays the fresh url', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      world.intro = () => new Response(JSON.stringify({ phase: 'STARTED', url: 'https://cdn.test/film-2.mp4' }))
      fireEvent.error(film()!)
      await waitFor(() => expect(film()).toHaveAttribute('src', 'https://cdn.test/film-2.mp4'))
      expect(screen.queryByText('La escena no aparece')).not.toBeInTheDocument()
      await waitFor(() => expect(play).toHaveBeenCalledTimes(2))
    })

    it('shows "La escena no aparece" on a second error, focused on the sound button, and no more reads', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      world.intro = () => new Response(JSON.stringify({ phase: 'STARTED', url: 'https://cdn.test/film-2.mp4' }))
      fireEvent.error(film()!)
      await waitFor(() => expect(film()).toHaveAttribute('src', 'https://cdn.test/film-2.mp4'))
      const reads = introReads
      fireEvent.error(film()!)
      expect(await screen.findByRole('alert')).toHaveTextContent('La escena no aparece')
      expect(screen.getByRole('alert')).toHaveTextContent('El inspector puede saltarla desde su móvil')
      expect(film()).toBeNull()
      await waitFor(() => expect(screen.getByRole('button', { name: /Sonido/ })).toHaveFocus())
      expect(introReads).toBe(reads)
    })

    it('shows it when the re-read comes back without a url, or fails', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      world.intro = () => new Response(JSON.stringify({ phase: 'STARTED' }))
      fireEvent.error(film()!)
      expect(await screen.findByRole('alert')).toHaveTextContent('La escena no aparece')
    })

    it('shows it when the re-read fails', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      world.intro = () => new Response('{}', { status: 500 })
      fireEvent.error(film()!)
      expect(await screen.findByRole('alert')).toHaveTextContent('La escena no aparece')
    })

    it('shows it at once when the film was removed (STARTED without url)', async () => {
      world.intro = () => new Response(JSON.stringify({ phase: 'STARTED' }))
      mount()
      await answerGate()
      expect(await screen.findByRole('alert')).toHaveTextContent('La escena no aparece')
      expect(play).not.toHaveBeenCalled()
      expect(introReads).toBe(1)
    })

    it('goes on to stage 1 when the Inspector skips from the unavailable screen', async () => {
      world.intro = () => new Response(JSON.stringify({ phase: 'STARTED' }))
      mount()
      await answerGate()
      await screen.findByRole('alert')
      world.stage = stage1
      act(() => stream().emit('stage.unlocked'))
      expect(await screen.findByText('Etapa 1 de 3')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('tells the API when the film ends, shows the dark screen, and opens stage 1 on the unlock', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      fireEvent.ended(film()!)
      expect(await screen.findByText('Central abre la etapa 1…')).toBeInTheDocument()
      expect(film()).toBeNull()
      await waitFor(() => expect(finishCalls).toBe(1))
      expect(String((vi.mocked(fetch).mock.calls.find(([u]) => String(u).includes('/intro/finish'))?.[0]))).toContain('seat=display')
      world.stage = stage1
      act(() => stream().emit('stage.unlocked'))
      expect(await screen.findByText('Etapa 1 de 3')).toBeInTheDocument()
      expect(screen.queryByText('Central abre la etapa 1…')).not.toBeInTheDocument()
    })

    it('finishes only once however many times it ends', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      const el = film()!
      fireEvent.ended(el)
      fireEvent.ended(el)
      await waitFor(() => expect(finishCalls).toBe(1))
    })

    it('tries again when the line is cut, and stops after a few tries', async () => {
      let n = 0
      world.finish = () => {
        n++
        throw new TypeError('network')
      }
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      fireEvent.ended(film()!)
      await waitFor(() => expect(finishCalls).toBeGreaterThanOrEqual(2), { timeout: FINISH_RETRY_MS * 3 })
      expect(n).toBeGreaterThanOrEqual(2)
      expect(screen.getByText('Central abre la etapa 1…')).toBeInTheDocument()
    })

    it('stops trying on a refusal', async () => {
      world.finish = () => new Response(JSON.stringify({ code: 'FORBIDDEN' }), { status: 403 })
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      fireEvent.ended(film()!)
      await waitFor(() => expect(finishCalls).toBe(1))
      await new Promise((r) => setTimeout(r, FINISH_RETRY_MS + 200))
      expect(finishCalls).toBe(1)
    })

    it('goes dark when the Inspector skips while the film runs', async () => {
      mount()
      await answerGate()
      await waitFor(() => expect(film()).not.toBeNull())
      world.intro = () => new Response(JSON.stringify({ phase: 'FINISHED' }))
      world.stage = stage1
      act(() => stream().emit('stage.unlocked'))
      expect(await screen.findByText('Etapa 1 de 3')).toBeInTheDocument()
      expect(film()).toBeNull()
    })

    it('waits for the arrival teleprinter before playing', async () => {
      arrival.mark()
      mount()
      await screen.findByRole('dialog', { name: '¿Con sonido?' })
      await userEvent.keyboard('a')
      await screen.findByText('Tablero conectado.')
      expect(play).not.toHaveBeenCalled()
      await waitFor(() => expect(document.querySelector('.teletype')).toBeNull(), { timeout: 8000 })
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
    }, 12_000)
  })
})
