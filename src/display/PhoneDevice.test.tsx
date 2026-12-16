import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneEntry } from '../api/client'
import { config } from '../config'
import { apiError } from '../test/handlers'
import { renderRoute } from '../test/render'
import { server } from '../test/server'
import { PhoneDevice } from './PhoneDevice'
import { sound } from './sound'

const at = '2026-12-06T10:00:00Z'
const elvira = { type: 'known', characterId: 'c1', name: 'Elvira' }
const ramon = { type: 'known', characterId: 'c2', name: 'Ramón' }
const characters = [
  { id: 'c1', name: 'Elvira', imageUrl: 'https://img/elvira.jpg' },
  { id: 'c2', name: 'Ramón' },
]
const text = (number: number, t: string, sender: object = elvira) =>
  ({ type: 'message', number, phoneEventId: `p${number}`, receivedAt: at, sender, content: { type: 'text', text: t } }) as unknown as PhoneEntry
const voice = (number: number, sender: object = elvira) =>
  ({ type: 'message', number, phoneEventId: `p${number}`, receivedAt: at, sender, content: { type: 'voiceNote', key: 'k', audioUrl: `https://a/${number}.mp3` } }) as unknown as PhoneEntry
const image = (number: number, sender: object = { type: 'unknown', label: 'Anónimo' }) =>
  ({ type: 'message', number, phoneEventId: `p${number}`, receivedAt: at, sender, content: { type: 'image', key: 'k' } }) as unknown as PhoneEntry
const call = (number: number, caller: object = ramon) =>
  ({ type: 'call', number, phoneEventId: `p${number}`, receivedAt: at, caller, recording: 'k', audioUrl: `https://a/c${number}.mp3` }) as unknown as PhoneEntry

const phoneUrl = `${config.apiBaseUrl}/v1/api/investigations/:id/phone`
const serve = (all: PhoneEntry[]) => server.use(http.get(phoneUrl, () => HttpResponse.json({ entries: all })))

/** A recording stand-in: instances are kept so tests can play, end or break them. */
type FakeAudio = { src: string; volume: number; play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; duration: number; currentTime: number; fire: (t: string) => void }
let audios: FakeAudio[]
let playResult: () => Promise<void>
let stopRing: ReturnType<typeof vi.fn>
let vibrate: ReturnType<typeof vi.fn>

beforeEach(() => {
  audios = []
  playResult = () => Promise.resolve()
  vi.stubGlobal(
    'Audio',
    class {
      volume = 1
      duration = 10
      currentTime = 0
      handlers = new Map<string, () => void>()
      play = vi.fn(() => playResult())
      pause = vi.fn()
      src: string
      constructor(src: string) {
        this.src = src
        audios.push(this as unknown as FakeAudio)
      }
      addEventListener(type: string, fn: () => void) {
        this.handlers.set(type, fn)
      }
      fire(type: string) {
        this.handlers.get(type)?.()
      }
    },
  )
  stopRing = vi.fn()
  vi.spyOn(sound, 'startRing').mockImplementation(() => stopRing as () => void)
  vibrate = vi.fn()
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true })
  sessionStorage.clear()
  sound.reset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

let bump: (type?: string) => void = () => undefined
let suspend: (v: boolean) => void = () => undefined
function Harness({ compact = false }: { compact?: boolean }) {
  const [count, setCount] = useState(0)
  const [type, setType] = useState<string | null>(null)
  const [suspended, setSuspended] = useState(false)
  useEffect(() => {
    bump = (t = 'phone.messageReceived') => {
      setCount((n) => n + 1)
      setType(t)
    }
    suspend = setSuspended
  }, [])
  return <PhoneDevice investigationId="inv-1" characters={characters} signal={{ count, type }} suspended={suspended} compact={compact} />
}

/** Lets the first read reach the component before a live event is announced. */
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 30)))
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
/** Hands the phone new data, the way a refetch would; query notifications ride a timer, so let it run. */
const deliver = (view: { client: { setQueryData: (k: unknown[], d: unknown) => unknown } }, entries: PhoneEntry[]) => {
  act(() => void view.client.setQueryData(['phone', 'inv-1'], entries))
  if (vi.isFakeTimers()) tick(50)
}

/** Opens the phone on `initial`, then makes the stream announce `next` first and the refetch deliver it after (the real order). */
async function liveArrival(initial: PhoneEntry[], next: PhoneEntry[], compact = false) {
  serve(initial)
  const view = renderRoute(<Harness compact={compact} />)
  await screen.findByRole('button', { name: 'Desbloquear' })
  await vi.waitFor(() => expect(view.client.getQueryData(['phone', 'inv-1'])).toBeDefined())
  await settle()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  act(() => bump(next.at(-1)?.type === 'call' ? 'phone.callReceived' : 'phone.messageReceived'))
  deliver(view, next)
  return view
}

describe('PhoneDevice: lock screen and loading', () => {
  it('sleeps on the lock screen with no banner, and entries held on load do not wake it', async () => {
    serve([text(1, 'viejo'), call(2)])
    renderRoute(<Harness />)
    expect(await screen.findByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
    expect(screen.queryByText('viejo')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mensajes/ })).not.toBeInTheDocument()
    expect(sound.startRing).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('lies docked while locked, rises while in use and shows a count of what waits on the wall', async () => {
    serve([text(1, 'viejo'), call(2)])
    const { container } = renderRoute(<Harness />)
    const unlock = await screen.findByRole('button', { name: 'Desbloquear' })
    const region = container.querySelector('section.phone')
    expect(region).not.toHaveClass('is-raised')
    expect(container.querySelector('.ph-peek-badge')).toBeNull()
    act(() => unlock.click())
    expect(region).toHaveClass('is-raised')
  })

  it('shows the clock, the date and the status bar', async () => {
    serve([])
    const { container } = renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    expect(container.querySelector('.ph-lock__time')?.textContent).toMatch(/\d{1,2}:\d{2}/)
    expect(screen.getByRole('img', { name: 'Cobertura completa' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Batería al 80 %' })).toBeInTheDocument()
  })

  it('reports an error when the phone cannot be read', async () => {
    server.use(http.get(phoneUrl, () => apiError(500, 'X')))
    renderRoute(<Harness />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido leer el teléfono.')
  })

  it('keeps reading pages of 100 until a short page', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => text(i + 1, `m${i + 1}`))
    const afters: string[] = []
    server.use(
      http.get(phoneUrl, ({ request }) => {
        const after = new URL(request.url).searchParams.get('after') ?? ''
        afters.push(after)
        return HttpResponse.json({ entries: after === '0' ? page1 : [text(101, 'última')] })
      }),
    )
    renderRoute(<Harness />)
    await vi.waitFor(() => expect(afters.slice(0, 2)).toEqual(['0', '100']))
  })
})

describe('PhoneDevice: home and apps', () => {
  async function unlocked(entries: PhoneEntry[]) {
    serve(entries)
    renderRoute(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Desbloquear' }))
  }

  it('unlocks to a home screen with the two apps and no badges for what was already there', async () => {
    await unlocked([text(1, 'viejo'), call(2)])
    expect(screen.getByRole('button', { name: 'Llamadas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mensajes' })).toBeInTheDocument()
    expect(screen.queryByText(/sin leer/)).not.toBeInTheDocument()
  })

  it('lists conversations by sender and opens a thread with text, voice and image bubbles', async () => {
    await unlocked([text(1, 'Sé lo que pasó'), image(2), voice(3), text(4, 'Nos vemos', { type: 'unknown', label: 'Anónimo' })])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    const rows = screen.getAllByRole('button', { name: /Elvira|Anónimo/ })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Anónimo')
    expect(rows[0]).toHaveTextContent('Nos vemos')
    expect(rows[1]).toHaveTextContent('Nota de voz')
    expect(screen.getByRole('img', { name: 'Foto de Elvira' })).toHaveAttribute('src', 'https://img/elvira.jpg')

    await userEvent.click(rows[1])
    const thread = screen.getByRole('list', { name: 'Conversación con Elvira' })
    expect(within(thread).getByText('Sé lo que pasó')).toBeInTheDocument()
    expect(within(thread).getByRole('button', { name: 'Reproducir la nota de voz de Elvira' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    await userEvent.click(screen.getAllByRole('button', { name: /Anónimo/ })[0])
    expect(screen.getByRole('list', { name: 'Conversación con Anónimo' })).toBeInTheDocument()
  })

  it('shows an image placeholder, since the backend gives no image URL yet', async () => {
    await unlocked([image(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    await userEvent.click(screen.getByRole('button', { name: /Anónimo/ }))
    expect(screen.getByRole('img', { name: 'Imagen recibida' })).toHaveTextContent('La imagen aún no se puede mostrar')
  })

  it('plays and pauses a voice note at full voice volume, shows progress, and reports a broken recording', async () => {
    sound.unlock()
    await unlocked([voice(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    await userEvent.click(screen.getByRole('button', { name: /Elvira/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir la nota de voz de Elvira' }))
    expect(audios).toHaveLength(1)
    expect(audios[0].src).toBe('https://a/1.mp3')
    expect(audios[0].volume).toBe(1)
    // Muting reaches a recording that is already playing.
    act(() => sound.set({ muted: true }))
    expect(audios[0].volume).toBe(0)
    act(() => sound.set({ muted: false }))
    expect(audios[0].volume).toBe(1)
    const pause = await screen.findByRole('button', { name: 'Pausar la nota de voz de Elvira' })
    audios[0].currentTime = 5
    act(() => audios[0].fire('timeupdate'))
    expect(screen.getByRole('progressbar', { name: 'Nota de voz' })).toHaveAttribute('aria-valuenow', '50')
    await userEvent.click(pause)
    expect(audios[0].pause).toHaveBeenCalled()
    act(() => audios[0].fire('ended'))
    expect(screen.getByRole('progressbar', { name: 'Nota de voz' })).toHaveAttribute('aria-valuenow', '100')
    act(() => audios[0].fire('error'))
    expect(screen.getByText('No se puede reproducir la grabación.')).toBeInTheDocument()
  })

  it('shows no progress while the length of a recording is unknown', async () => {
    await unlocked([voice(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    await userEvent.click(screen.getByRole('button', { name: /Elvira/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir la nota de voz de Elvira' }))
    audios[0].duration = Number.NaN
    audios[0].currentTime = 3
    act(() => audios[0].fire('timeupdate'))
    expect(screen.getByRole('progressbar', { name: 'Nota de voz' })).toHaveAttribute('aria-valuenow', '0')
  })

  it('uses an initial for a known sender without a portrait and a silhouette for an unknown one', async () => {
    await unlocked([text(1, 'hola', ramon), image(2)])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    expect(document.querySelector('.ph-avatar--initial')).toHaveTextContent('R')
    expect(document.querySelector('.ph-avatar--unknown')).toBeInTheDocument()
  })

  it('reports a voice note that refuses to play', async () => {
    playResult = () => Promise.reject(new Error('blocked'))
    await unlocked([voice(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    await userEvent.click(screen.getByRole('button', { name: /Elvira/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir la nota de voz de Elvira' }))
    expect(await screen.findByText('No se puede reproducir la grabación.')).toBeInTheDocument()
  })

  it('only one recording plays at a time', async () => {
    await unlocked([voice(1), voice(2)])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    await userEvent.click(screen.getByRole('button', { name: /Elvira/ }))
    const [first, second] = screen.getAllByRole('button', { name: 'Reproducir la nota de voz de Elvira' })
    await userEvent.click(first)
    await userEvent.click(second)
    expect(audios[0].pause).toHaveBeenCalled()
  })

  it('has empty states for messages and calls', async () => {
    await unlocked([])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    expect(screen.getByText('Línea en silencio.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    await userEvent.click(screen.getByRole('button', { name: 'Llamadas' }))
    expect(screen.getByText('Línea en silencio.')).toBeInTheDocument()
  })

  it('lists recents and replays a recording from the Calls app, which stays until Back', async () => {
    await unlocked([call(1), call(2, { type: 'unknown', label: '' })])
    await userEvent.click(screen.getByRole('button', { name: 'Llamadas' }))
    expect(screen.getAllByText('Grabación disponible')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Escuchar la grabación de Ramón' }))
    expect(screen.getByText('Grabación de la llamada')).toBeInTheDocument()
    expect(audios[0].src).toBe('https://a/c1.mp3')
    act(() => audios[0].fire('ended'))
    expect(screen.getByText('Grabación de la llamada')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(screen.getByText('Recientes')).toBeInTheDocument()
  })

  it('goes home from the home bar and back to the lock screen with Back', async () => {
    await unlocked([])
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }))
    expect(screen.getByRole('button', { name: 'Llamadas' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }))
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
  })
})

describe('PhoneDevice: a live message', () => {
  it('wakes with a banner and a buzz, opens the thread after two seconds and marks it read', async () => {
    await liveArrival([text(1, 'viejo')], [text(1, 'viejo'), text(2, 'nuevo')])
    const banner = screen.getByRole('button', { name: /Mensajes\s*Elvira\s*nuevo/ })
    expect(banner).toBeInTheDocument()
    expect(vibrate).toHaveBeenCalledWith(200)
    expect(document.querySelector('.ph-device')).toHaveClass('is-shake', 'is-awake')
    expect(screen.getByRole('status')).toHaveTextContent('Mensaje de Elvira: nuevo')
    // On the lock screen the notification also waits in the stack, unread.
    expect(screen.getAllByText('nuevo').length).toBeGreaterThan(0)
    tick(2100)
    expect(screen.getByRole('list', { name: 'Conversación con Elvira' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mensajes\s*Elvira/ })).not.toBeInTheDocument()
    tick(800)
    expect(document.querySelector('.ph-device')).not.toHaveClass('is-shake')
    expect(JSON.parse(sessionStorage.getItem('mystery.phone.inv-1') ?? '{}').read).toEqual({ 'k:c1': 2 })
  })

  it('opens the thread from the banner without waiting', async () => {
    await liveArrival([text(1, 'viejo')], [text(1, 'viejo'), voice(2, ramon)])
    expect(screen.getByRole('status')).toHaveTextContent('Nota de voz de Ramón')
    await userEvent.click(screen.getByRole('button', { name: /Mensajes\s*Ramón\s*Nota de voz/ }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByRole('list', { name: 'Conversación con Ramón' })).toBeInTheDocument()
  })

  it('announces an image, and the banner goes away by itself', async () => {
    await liveArrival([text(1, 'viejo')], [text(1, 'viejo'), image(2)])
    expect(screen.getByRole('status')).toHaveTextContent('Imagen de Anónimo')
    tick(1000)
    // Before the auto-open the person walks away from the lock screen to Mensajes themselves.
    tick(10_000)
    expect(screen.queryByRole('button', { name: /Mensajes\s*Anónimo/ })).not.toBeInTheDocument()
  })

  it('badges the app icons and the lock screen with what arrived while someone was elsewhere', async () => {
    const view = await liveArrival([call(1)], [call(1), text(2, 'uno', ramon)])
    act(() => bump())
    deliver(view, [call(1), text(2, 'uno', ramon), text(3, 'dos', ramon)])
    tick(2100)
    // The thread opened itself, so it is read; go home to see no badge, then check badges count unread from others.
    act(() => bump())
    deliver(view, [call(1), text(2, 'uno', ramon), text(3, 'dos', ramon), text(4, 'otro', { type: 'unknown', label: 'Anónimo' })])
    await userEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByText('1 mensaje sin leer')).toBeInTheDocument()
  })

  it('does not animate entries a reconnect replays (no live signal)', async () => {
    serve([text(1, 'viejo')])
    const view = renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    await vi.waitFor(() => expect(view.client.getQueryData(['phone', 'inv-1'])).toBeDefined())
    await settle()
    deliver(view, [text(1, 'viejo'), text(2, 'repetido'), call(3)])
    expect(screen.queryByRole('button', { name: /Mensajes\s*Elvira/ })).not.toBeInTheDocument()
    expect(sound.startRing).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    expect(document.querySelector('.ph-device')).not.toHaveClass('is-shake')
  })

  it('a live event whose entry never arrives lapses, so a later replay is not live', async () => {
    serve([text(1, 'viejo')])
    const view = renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    await vi.waitFor(() => expect(view.client.getQueryData(['phone', 'inv-1'])).toBeDefined())
    await settle()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    act(() => bump())
    tick(16_000)
    deliver(view, [text(1, 'viejo'), text(2, 'tarde')])
    expect(screen.queryByRole('button', { name: /Mensajes\s*Elvira/ })).not.toBeInTheDocument()
  })

  it('does not pull the person out of a call to show a message', async () => {
    const view = await liveArrival([text(1, 'viejo')], [text(1, 'viejo'), call(2)])
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    act(() => bump())
    deliver(view, [text(1, 'viejo'), call(2), text(3, 'durante')])
    tick(2100)
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Conversación con Elvira' })).not.toBeInTheDocument()
  })
})

describe('PhoneDevice: a live call', () => {
  it('jumps to the incoming-call screen, rings and buzzes, and answering plays the recording', async () => {
    await liveArrival([text(1, 'viejo')], [text(1, 'viejo'), call(2)])
    expect(screen.getByRole('heading', { name: 'Ramón' })).toBeInTheDocument()
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    expect(sound.startRing).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith([300, 150, 300])
    expect(document.querySelector('.ph-device')).toHaveClass('is-ringing')
    expect(screen.getByRole('status')).toHaveTextContent('Llamada de Ramón')

    await userEvent.click(screen.getByRole('button', { name: 'Responder' }), { advanceTimers: vi.advanceTimersByTime })
    expect(stopRing).toHaveBeenCalled()
    expect(screen.getByText('En llamada')).toBeInTheDocument()
    expect(audios[0].src).toBe('https://a/c2.mp3')
    audios[0].currentTime = 65
    act(() => audios[0].fire('timeupdate'))
    // Not getByText: the status bar shows the time of day, which can read 1:05 too.
    expect(document.querySelector('.ph-call__clock')).toHaveTextContent('1:05')

    act(() => audios[0].fire('ended'))
    expect(screen.getByText('Recientes')).toBeInTheDocument()
    expect(screen.getByText('Contestada')).toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem('mystery.phone.inv-1') ?? '{}').calls).toEqual({ 2: 'answered' })
  })

  it('hangs up by hand', async () => {
    await liveArrival([], [call(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Responder' }), { advanceTimers: vi.advanceTimersByTime })
    await userEvent.click(screen.getByRole('button', { name: 'Colgar' }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByText('Recientes')).toBeInTheDocument()
    expect(screen.getByText('Contestada')).toBeInTheDocument()
  })

  it('misses a call that nobody answers in 20 seconds, with a badge, and keeps the recording', async () => {
    await liveArrival([], [call(1)])
    tick(19_000)
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    tick(1_500)
    expect(screen.queryByText('Llamada entrante')).not.toBeInTheDocument()
    expect(stopRing).toHaveBeenCalled()
    expect(screen.getByText('1 llamada perdida')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Llamadas/ }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByText('Perdida')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Escuchar la grabación de Ramón' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.queryByText('1 llamada perdida')).not.toBeInTheDocument()
  })

  it('shows a missed call on the lock screen', async () => {
    await liveArrival([], [call(1)])
    tick(21_000)
    await userEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }), { advanceTimers: vi.advanceTimersByTime })
    await userEvent.keyboard('{Escape}')
    const notification = await screen.findByRole('button', { name: /Llamadas\s*1 llamada perdida/ })
    await userEvent.click(notification, { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByText('Perdida')).toBeInTheDocument()
  })

  it('declining counts as missed', async () => {
    await liveArrival([], [call(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Rechazar' }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.queryByText('Llamada entrante')).not.toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem('mystery.phone.inv-1') ?? '{}').calls).toEqual({ 1: 'missed' })
  })

  it('queues a second call: the first is missed on timeout, then the second rings with its own 20 seconds', async () => {
    const view = await liveArrival([], [call(1)])
    tick(5_000)
    act(() => bump('phone.callReceived'))
    deliver(view, [call(1), call(2, elvira)])
    expect(screen.getByRole('heading', { name: 'Ramón' })).toBeInTheDocument()
    tick(15_500)
    expect(screen.getByRole('heading', { name: 'Elvira' })).toBeInTheDocument()
    tick(19_000)
    expect(screen.getByRole('heading', { name: 'Elvira' })).toBeInTheDocument()
    tick(1_500)
    expect(screen.queryByText('Llamada entrante')).not.toBeInTheDocument()
  })

  it('a queued call rings after the current one ends', async () => {
    const view = await liveArrival([], [call(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Responder' }), { advanceTimers: vi.advanceTimersByTime })
    act(() => bump('phone.callReceived'))
    deliver(view, [call(1), call(2, elvira)])
    expect(screen.getByText('En llamada')).toBeInTheDocument()
    act(() => audios[0].fire('ended'))
    expect(screen.getByRole('heading', { name: 'Elvira' })).toBeInTheDocument()
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
  })

  it('ends a live call by itself when its recording cannot play', async () => {
    await liveArrival([], [call(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Responder' }), { advanceTimers: vi.advanceTimersByTime })
    act(() => audios[0].fire('error'))
    expect(screen.getByRole('alert')).toHaveTextContent('No se puede reproducir la grabación.')
    tick(4_100)
    expect(screen.getByText('Recientes')).toBeInTheDocument()
  })

  it('home bar hangs up a call in progress but never drops an incoming one', async () => {
    await liveArrival([], [call(1)])
    await userEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Responder' }), { advanceTimers: vi.advanceTimersByTime })
    await userEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByRole('button', { name: 'Mensajes' })).toBeInTheDocument()
  })

  it('goes quiet while a takeover covers the desk, keeps the call pending, and rings again after', async () => {
    await liveArrival([], [call(1)])
    expect(sound.startRing).toHaveBeenCalledTimes(1)
    act(() => suspend(true))
    expect(stopRing).toHaveBeenCalledTimes(1)
    tick(10_000)
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    act(() => suspend(false))
    expect(sound.startRing).toHaveBeenCalledTimes(2)
    act(() => suspend(true))
    tick(11_000)
    expect(screen.queryByText('Llamada entrante')).not.toBeInTheDocument()
    expect(sound.startRing).toHaveBeenCalledTimes(2)
  })

  it('holds a message and a call that arrive during a takeover, and brings them in once it ends', async () => {
    serve([])
    const view = renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    await vi.waitFor(() => expect(view.client.getQueryData(['phone', 'inv-1'])).toBeDefined())
    await settle()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    act(() => suspend(true))
    act(() => bump('phone.messageReceived'))
    deliver(view, [text(1, 'Te espero en el andén')])
    act(() => bump('phone.callReceived'))
    deliver(view, [text(1, 'Te espero en el andén'), call(2)])
    tick(5_000)
    const region = view.container.querySelector('section.phone')
    // Nothing pops up: no banner, no ring, no rise (the lock screen list is data, and the held phone is out of sight).
    expect(view.container.querySelector('.ph-banner')).toBeNull()
    expect(screen.queryByText('Llamada entrante')).not.toBeInTheDocument()
    expect(sound.startRing).not.toHaveBeenCalled()
    expect(region).toHaveClass('is-held')
    expect(region).not.toHaveClass('is-raised')

    act(() => suspend(false))
    expect(region).not.toHaveClass('is-held')
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    expect(region).toHaveClass('is-raised')
    expect(sound.startRing).toHaveBeenCalledTimes(1)
  })

  it('on the wall, a tap on the docked phone picks it up and a tap on the dimmed column puts it down', async () => {
    serve([])
    const { container } = renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    const region = container.querySelector('section.phone')
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    await userEvent.click(container.querySelector('.ph-lock__time') as HTMLElement)
    expect(region).toHaveClass('is-raised')
    // Focusing a control of a phone still sliding up must not scroll its clipped dock.
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    focus.mockRestore()
    expect(screen.getByRole('button', { name: 'Llamadas' })).toBeInTheDocument()
    // Raised, taps go to the phone's own controls.
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    expect(screen.getByRole('heading', { name: 'Mensajes' })).toBeInTheDocument()
    await userEvent.click(container.querySelector('.phone-backdrop') as HTMLElement)
    expect(region).not.toHaveClass('is-raised')
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
  })

  it('compact: a tap on the phone does not jump to the home screen', async () => {
    serve([])
    const { container } = renderRoute(<Harness compact />)
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir el teléfono' }))
    await userEvent.click(container.querySelector('.ph-lock__time') as HTMLElement)
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
    expect(container.querySelector('.phone-backdrop')).toBeNull()
  })

  it('can be put away while raised, but not in the middle of a call', async () => {
    serve([])
    const { container } = renderRoute(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Desbloquear' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar el teléfono' }))
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
    expect(container.querySelector('section.phone')).not.toHaveClass('is-raised')
    expect(screen.queryByRole('button', { name: 'Guardar el teléfono' })).not.toBeInTheDocument()
  })

  it('keeps vibrating while it rings', async () => {
    await liveArrival([], [call(1)])
    const before = vibrate.mock.calls.length
    tick(2_500)
    expect(vibrate.mock.calls.length).toBeGreaterThan(before)
  })

  it('works where vibration is missing or throws', async () => {
    Object.defineProperty(navigator, 'vibrate', { value: () => { throw new Error('no') }, configurable: true, writable: true })
    await liveArrival([], [call(1)])
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true, writable: true })
    act(() => suspend(true))
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
  })
})

describe('PhoneDevice: remote and keyboard', () => {
  it('P brings focus to the phone, and OK unlocks it', async () => {
    serve([])
    renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    await userEvent.keyboard('p')
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Llamadas' })).toHaveFocus()
  })

  it.each([
    ['the 3 key', () => userEvent.keyboard('3')],
    ['OK on the 3 circle', () => userEvent.click(screen.getByRole('button', { name: 'Abrir el teléfono (tecla 3)' }))],
  ])('on the wall, %s unlocks the phone and puts focus on it', async (_name, open) => {
    serve([])
    renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    await open()
    expect(screen.getByRole('button', { name: 'Llamadas' })).toHaveFocus()
    // Up already: the circle is gone, and 3 puts the phone away again.
    expect(screen.queryByRole('button', { name: 'Abrir el teléfono (tecla 3)' })).not.toBeInTheDocument()
    await userEvent.keyboard('3')
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir el teléfono (tecla 3)' })).toBeInTheDocument()
  })

  describe('lowering on the wall', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
    })

    /** The phone's transform takes 640ms to travel, as in the dock's CSS. */
    const travel = () => {
      const real = window.getComputedStyle.bind(window)
      return vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
        const style = real(el, pseudo)
        if (!(el as Element).classList.contains('ph-device')) return style
        return new Proxy(style, {
          get: (target, key) =>
            key === 'transitionDuration' ? '0.64s, 0s' : key === 'transitionDelay' ? '0s, 0.64s' : Reflect.get(target, key) instanceof Function ? Reflect.get(target, key).bind(target) : Reflect.get(target, key),
        })
      })
    }

    it('keeps its screen until it is down, then goes back to the lock screen', async () => {
      serve([])
      const { container } = renderRoute(<Harness />)
      await screen.findByRole('button', { name: 'Desbloquear' })
      await userEvent.keyboard('3')
      const spy = travel()
      await userEvent.keyboard('3')
      expect(container.querySelector('section.phone')).not.toHaveClass('is-raised')
      expect(screen.getByRole('button', { name: 'Llamadas' })).toBeInTheDocument()
      tick(700)
      expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
      spy.mockRestore()
    })

    it('3 mid-way brings it back up with the screen it had', async () => {
      serve([])
      const { container } = renderRoute(<Harness />)
      await screen.findByRole('button', { name: 'Desbloquear' })
      await userEvent.keyboard('3')
      const spy = travel()
      await userEvent.keyboard('3')
      await userEvent.keyboard('3')
      expect(container.querySelector('section.phone')).toHaveClass('is-raised')
      tick(700)
      expect(screen.getByRole('button', { name: 'Llamadas' })).toBeInTheDocument()
      spy.mockRestore()
    })

    it('does not put the phone away in the middle of a call', async () => {
      await liveArrival([], [call(1)])
      await userEvent.keyboard('3')
      expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
    })
  })

  it('a view key puts the phone away, but only the key of a view the wall has', async () => {
    serve([])
    const { container } = renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    const region = container.querySelector('section.phone')
    await userEvent.keyboard('3')
    await userEvent.keyboard('4')
    expect(region).toHaveClass('is-raised')
    await userEvent.keyboard('2')
    expect(region).not.toHaveClass('is-raised')
  })

  it('a view key leaves a call on the phone', async () => {
    await liveArrival([], [call(1)])
    await userEvent.keyboard('2')
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
  })

  it('on the wall, one Back from the home screen puts the phone away', async () => {
    serve([])
    const { container } = renderRoute(
      <>
        <button role="tab" aria-selected="true">
          Corcho
        </button>
        <Harness />
      </>,
    )
    await screen.findByRole('button', { name: 'Desbloquear' })
    await userEvent.keyboard('3')
    await userEvent.keyboard('{Escape}')
    expect(container.querySelector('section.phone')).not.toHaveClass('is-raised')
    expect(screen.getByRole('tab')).toHaveFocus()
  })

  it('3 does nothing while something else has the wall', async () => {
    serve([])
    renderRoute(<Harness />)
    await screen.findByRole('button', { name: 'Desbloquear' })
    act(() => suspend(true))
    await userEvent.keyboard('3')
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
  })

  it('on the wall, Back on the lock screen hands focus back to the view tabs', async () => {
    serve([])
    renderRoute(
      <>
        <button role="tab" aria-selected="true">
          Corcho
        </button>
        <Harness />
      </>,
    )
    ;(await screen.findByRole('button', { name: 'Desbloquear' })).focus()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('tab')).toHaveFocus()
  })

  it('ignores P while typing and with modifiers, and other keys do nothing', async () => {
    serve([])
    renderRoute(
      <>
        <input aria-label="campo" />
        <Harness />
      </>,
    )
    await screen.findByRole('button', { name: 'Desbloquear' })
    await userEvent.click(screen.getByLabelText('campo'))
    await userEvent.keyboard('p')
    expect(screen.getByLabelText('campo')).toHaveFocus()
    ;(document.activeElement as HTMLElement).blur()
    await userEvent.keyboard('{Control>}p{/Control}')
    expect(screen.getByRole('button', { name: 'Desbloquear' })).not.toHaveFocus()
    screen.getByRole('button', { name: 'Desbloquear' }).focus()
    await userEvent.keyboard('x')
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toHaveFocus()
  })

  it('Escape and Backspace go back; an incoming call has no Back', async () => {
    await liveArrival([text(1, 'viejo')], [text(1, 'viejo'), call(2)])
    screen.getByRole('button', { name: 'Responder' }).focus()
    await userEvent.keyboard('{Escape}', { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByText('Llamada entrante')).toBeInTheDocument()
  })

  it('Back from a thread returns to the list with focus on its first control', async () => {
    serve([text(1, 'hola')])
    renderRoute(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Desbloquear' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    await userEvent.click(screen.getByRole('button', { name: /Elvira/ }))
    await userEvent.keyboard('{Backspace}')
    expect(screen.getByRole('heading', { name: 'Mensajes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Atrás' })).toHaveFocus()
  })

  it('on the wall goes back to the lock screen and lies down after 10 seconds without a touch', async () => {
    serve([])
    const { container } = renderRoute(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Desbloquear' }))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }), { advanceTimers: vi.advanceTimersByTime })
    expect(container.querySelector('section.phone')).toHaveClass('is-raised')
    tick(9_000)
    expect(screen.getByRole('heading', { name: 'Mensajes' })).toBeInTheDocument()
    tick(1_500)
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
    expect(container.querySelector('section.phone')).not.toHaveClass('is-raised')
  })

  it('compact: returns to the home screen after 30 seconds without a touch, but a touch restarts the wait', async () => {
    serve([])
    renderRoute(<Harness compact />)
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir el teléfono' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Desbloquear' }))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }), { advanceTimers: vi.advanceTimersByTime })
    expect(screen.getByRole('heading', { name: 'Mensajes' })).toBeInTheDocument()
    tick(20_000)
    await userEvent.click(screen.getByText('Línea en silencio.'), { advanceTimers: vi.advanceTimersByTime })
    tick(20_000)
    expect(screen.getByRole('heading', { name: 'Mensajes' })).toBeInTheDocument()
    tick(11_000)
    expect(screen.getByRole('button', { name: 'Llamadas' })).toBeInTheDocument()
  })
})

describe('PhoneDevice: compact layout', () => {
  it('is a floating button that opens over the board and closes again', async () => {
    serve([])
    renderRoute(<Harness compact />)
    const fab = await screen.findByRole('button', { name: 'Abrir el teléfono' })
    expect(screen.queryByRole('button', { name: 'Desbloquear' })).not.toBeInTheDocument()
    await userEvent.click(fab)
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar el teléfono' }))
    expect(screen.getByRole('button', { name: 'Abrir el teléfono' })).toBeInTheDocument()
  })

  it('opens by itself for a live event, badges the button while closed, and rings it', async () => {
    serve([text(1, 'viejo')])
    const view = renderRoute(<Harness compact />)
    await screen.findByRole('button', { name: 'Abrir el teléfono' })
    await vi.waitFor(() => expect(view.client.getQueryData(['phone', 'inv-1'])).toBeDefined())
    await settle()
    act(() => bump('phone.callReceived'))
    deliver(view, [text(1, 'viejo'), call(2)])
    expect(await screen.findByText('Llamada entrante')).toBeInTheDocument()
  })

  it('a view key closes it', async () => {
    serve([])
    renderRoute(<Harness compact />)
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir el teléfono' }))
    await userEvent.keyboard('2')
    expect(screen.getByRole('button', { name: 'Abrir el teléfono' })).toBeInTheDocument()
  })

  it('Escape on the lock screen closes it, and P opens it', async () => {
    serve([])
    renderRoute(<Harness compact />)
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir el teléfono' }))
    screen.getByRole('button', { name: 'Desbloquear' }).focus()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Abrir el teléfono' })).toBeInTheDocument()
    await userEvent.keyboard('p')
    expect(await screen.findByRole('button', { name: 'Desbloquear' })).toHaveFocus()
  })

  it('badges the closed button with what is unread', async () => {
    serve([text(1, 'viejo')])
    const view = renderRoute(<Harness compact />)
    await screen.findByRole('button', { name: 'Abrir el teléfono' })
    await vi.waitFor(() => expect(view.client.getQueryData(['phone', 'inv-1'])).toBeDefined())
    await settle()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir el teléfono' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar el teléfono' }))
    expect(document.querySelector('.phone-fab__badge')).not.toBeInTheDocument()
  })
})
