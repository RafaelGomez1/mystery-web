import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { useInvestigationStream } from './useInvestigationStream'

class FakeEventSource {
  static instances: FakeEventSource[] = []
  static CLOSED = 2
  readyState = 1
  listeners = new Map<string, (e: MessageEvent<string>) => void>()
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  url: string
  init: { withCredentials: boolean }
  constructor(url: string, init: { withCredentials: boolean }) {
    this.url = url
    this.init = init
    FakeEventSource.instances.push(this)
  }
  addEventListener(type: string, fn: (e: MessageEvent<string>) => void) {
    this.listeners.set(type, fn)
  }
  close() {
    this.closed = true
    this.readyState = 2
  }
  emit(type: string, data: object) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) } as MessageEvent<string>)
  }
}

describe('useInvestigationStream', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  function setup() {
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    return { spy, ...renderHook(() => useInvestigationStream('inv-1', true), { wrapper }) }
  }

  it('opens with credentials, re-reads members on member events and stops on a terminal event', async () => {
    const { result, spy } = setup()
    const es = FakeEventSource.instances[0]
    expect(es.init.withCredentials).toBe(true)
    expect(es.url).toContain('/investigations/inv-1/events')
    es.onopen?.()
    await waitFor(() => expect(result.current).toBe('open'))

    es.emit('member.joined', { sequence: 3, replayed: false })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['members', 'inv-1'] })

    es.emit('stage.unlocked', { sequence: 4, replayed: true })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv-1'] })

    es.emit('investigation.canceled', { sequence: 5 })
    await waitFor(() => expect(result.current).toBe('closed'))
    expect(es.closed).toBe(true)
  })
})

describe('useInvestigationStream recovery', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => vi.useRealTimers())

  function mount() {
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, ...renderHook(() => useInvestigationStream('inv-1', true), { wrapper }) }
  }

  it('reconnects with the last sequence when the browser gives up and the seat is still valid', async () => {
    const { result } = mount()
    const first = FakeEventSource.instances[0]
    first.onopen?.()
    first.emit('member.joined', { sequence: 7, replayed: false })
    act(() => {
      first.readyState = 2
      first.onerror?.()
    })
    expect(result.current).toBe('connecting')
    await act(async () => void (await vi.advanceTimersByTimeAsync(2500)))
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(FakeEventSource.instances[1].url).toContain('lastEventId=7')
  })

  it('stops for good when the seat read answers 401', async () => {
    const { result, client } = mount()
    client.setQueryDefaults(['investigation', 'inv-1'], { retry: false })
    // An active query whose read fails with 401: the seat is gone.
    const { QueryObserver } = await import('@tanstack/react-query')
    new QueryObserver(client, {
      queryKey: ['investigation', 'inv-1'],
      retry: false,
      queryFn: () => Promise.reject(new ApiError(401, 'UNAUTHORIZED')),
    }).subscribe(() => undefined)
    const first = FakeEventSource.instances[0]
    first.onopen?.()
    act(() => {
      first.readyState = 2
      first.onerror?.()
    })
    await waitFor(() => expect(result.current).toBe('closed'))
    await act(async () => void (await vi.advanceTimersByTimeAsync(40_000)))
    expect(FakeEventSource.instances).toHaveLength(1)
  })
})
