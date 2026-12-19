import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { FakeEventSource } from '../test/FakeEventSource'
import { EVENT_TYPES, TERMINAL_EVENTS, useInvestigationStream, type StreamEvent } from './useInvestigationStream'

describe('useInvestigationStream', () => {
  beforeEach(() => {
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  function setup() {
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    return { spy, ...renderHook(() => useInvestigationStream('inv-1', 'LEAD', true), { wrapper }) }
  }

  it('opens with credentials, re-reads members on member events and stops on a terminal event', async () => {
    const { result, spy } = setup()
    const es = FakeEventSource.instances[0]
    expect(es.init?.withCredentials).toBe(true)
    expect(es.url).toContain('/investigations/inv-1/events')
    expect(es.url).toContain('seat=lead')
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
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => vi.useRealTimers())

  function mount() {
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, ...renderHook(() => useInvestigationStream('inv-1', 'LEAD', true), { wrapper }) }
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
    expect(FakeEventSource.instances[1].url).toContain('seat=lead')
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

describe('useInvestigationStream events', () => {
  beforeEach(() => {
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
  })
  afterEach(() => vi.unstubAllGlobals())

  function mount(enabled = true, onEvent?: (e: StreamEvent) => void) {
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const hook = renderHook(({ on }) => useInvestigationStream('inv-1', 'LEAD', on, onEvent), { wrapper, initialProps: { on: enabled } })
    return { client, spy, ...hook }
  }

  it('does not connect while disabled and connects once enabled', () => {
    const { rerender, result } = mount(false)
    expect(FakeEventSource.instances).toHaveLength(0)
    expect(result.current).toBe('connecting')
    rerender({ on: true })
    expect(FakeEventSource.instances).toHaveLength(1)
  })

  it('subscribes to every event type and has no lastEventId on first connect', () => {
    mount()
    const es = FakeEventSource.last
    expect([...es.listeners.keys()].sort()).toEqual([...EVENT_TYPES].sort())
    expect(es.url).not.toContain('lastEventId')
    expect(TERMINAL_EVENTS.has('investigation.ended')).toBe(true)
  })

  it.each([
    ['phone.messageReceived', 'phone'],
    ['phone.callReceived', 'phone'],
    ['board.noteAdded', 'board'],
    ['board.noteRemoved', 'board'],
    ['member.removed', 'members'],
    ['accusation.failed', 'investigation'],
    ['stage.hintRevealed', 'investigation'],
  ])('%s invalidates only the %s query', (type, key) => {
    const { spy } = mount()
    FakeEventSource.last.emit(type, { sequence: 1 })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith({ queryKey: [key, 'inv-1'] })
  })

  it('stage.unlocked also refreshes the evidences', () => {
    const { spy } = mount()
    FakeEventSource.last.emit('stage.unlocked', { sequence: 1 })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv-1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['evidences', 'inv-1'] })
  })

  it('investigation.introStarted refreshes the investigation and the intro read', () => {
    expect(EVENT_TYPES).toContain('investigation.introStarted')
    const { spy } = mount()
    FakeEventSource.last.emit('investigation.introStarted', { sequence: 1 })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv-1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['intro', 'inv-1'] })
  })

  it('passes type, replayed flag and payload to onEvent, defaulting payload and replayed', () => {
    const onEvent = vi.fn()
    mount(true, onEvent)
    const es = FakeEventSource.last
    es.emit('board.noteAdded', { sequence: 1, replayed: true, payload: { id: 'n1' } })
    es.emit('board.noteAdded', { sequence: 2 })
    expect(onEvent).toHaveBeenNthCalledWith(1, { type: 'board.noteAdded', replayed: true, payload: { id: 'n1' } })
    expect(onEvent).toHaveBeenNthCalledWith(2, { type: 'board.noteAdded', replayed: false, payload: {} })
  })

  it('uses the latest onEvent callback without reconnecting', () => {
    const first = vi.fn()
    const second = vi.fn()
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { rerender } = renderHook(({ cb }) => useInvestigationStream('inv-1', 'LEAD', true, cb), { wrapper, initialProps: { cb: first } })
    rerender({ cb: second })
    FakeEventSource.last.emit('member.joined', { sequence: 1 })
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
    expect(FakeEventSource.instances).toHaveLength(1)
  })

  it('ignores malformed event data', () => {
    const onEvent = vi.fn()
    const { spy } = mount(true, onEvent)
    FakeEventSource.last.listeners.get('member.joined')?.({ data: '{not json' } as MessageEvent<string>)
    expect(onEvent).not.toHaveBeenCalled()
    expect(spy).not.toHaveBeenCalled()
  })

  it('does not track the sequence when it is not a number', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      mount()
      FakeEventSource.last.emit('member.joined', { sequence: '9' })
      act(() => FakeEventSource.last.fail(true))
      await act(async () => void (await vi.advanceTimersByTimeAsync(2500)))
      expect(FakeEventSource.instances).toHaveLength(2)
      expect(FakeEventSource.last.url).not.toContain('lastEventId')
    } finally {
      vi.useRealTimers()
    }
  })

  it('closes on investigation.ended and on unmount', async () => {
    const { result, unmount } = mount()
    const es = FakeEventSource.last
    es.emit('investigation.ended', { sequence: 1 })
    await waitFor(() => expect(result.current).toBe('closed'))
    expect(es.closed).toBe(true)
    unmount()
  })

  it('closes the source on unmount', () => {
    const { unmount } = mount()
    const es = FakeEventSource.last
    unmount()
    expect(es.closed).toBe(true)
  })

  it('stays connecting on a transient error where the browser keeps retrying', () => {
    const { result } = mount()
    const es = FakeEventSource.last
    act(() => es.open())
    expect(result.current).toBe('open')
    act(() => es.fail(false))
    expect(result.current).toBe('connecting')
    expect(FakeEventSource.instances).toHaveLength(1)
  })
})

describe('useInvestigationStream backoff', () => {
  beforeEach(() => {
    FakeEventSource.reset()
    vi.stubGlobal('EventSource', FakeEventSource)
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  function mount() {
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, ...renderHook(() => useInvestigationStream('inv-1', 'LEAD', true), { wrapper }) }
  }

  async function giveUp() {
    await act(async () => {
      FakeEventSource.last.fail(true)
      await vi.advanceTimersByTimeAsync(0)
    })
  }

  it('backs off exponentially (2s, 4s, ...) and resets after a successful open', async () => {
    mount()
    await giveUp()
    await act(async () => void (await vi.advanceTimersByTimeAsync(1900)))
    expect(FakeEventSource.instances).toHaveLength(1)
    await act(async () => void (await vi.advanceTimersByTimeAsync(200)))
    expect(FakeEventSource.instances).toHaveLength(2)

    await giveUp()
    await act(async () => void (await vi.advanceTimersByTimeAsync(3900)))
    expect(FakeEventSource.instances).toHaveLength(2)
    await act(async () => void (await vi.advanceTimersByTimeAsync(200)))
    expect(FakeEventSource.instances).toHaveLength(3)

    act(() => FakeEventSource.last.open())
    await giveUp()
    await act(async () => void (await vi.advanceTimersByTimeAsync(2100)))
    expect(FakeEventSource.instances).toHaveLength(4)
  })

  it('caps the delay at 30 seconds', async () => {
    mount()
    for (let i = 0; i < 6; i++) {
      await giveUp()
      await act(async () => void (await vi.advanceTimersByTimeAsync(31_000)))
    }
    const before = FakeEventSource.instances.length
    await giveUp()
    await act(async () => void (await vi.advanceTimersByTimeAsync(29_000)))
    expect(FakeEventSource.instances).toHaveLength(before)
    await act(async () => void (await vi.advanceTimersByTimeAsync(2_000)))
    expect(FakeEventSource.instances).toHaveLength(before + 1)
  })

  it.each([403, 404])('stops for good when the seat read answers %i', async (status) => {
    const { result, client } = mount()
    const { QueryObserver } = await import('@tanstack/react-query')
    new QueryObserver(client, {
      queryKey: ['investigation', 'inv-1'],
      retry: false,
      queryFn: () => Promise.reject(new ApiError(status, 'GONE')),
    }).subscribe(() => undefined)
    await giveUp()
    await waitFor(() => expect(result.current).toBe('closed'))
    await act(async () => void (await vi.advanceTimersByTimeAsync(40_000)))
    expect(FakeEventSource.instances).toHaveLength(1)
  })

  it('keeps retrying when the seat read fails with a server error', async () => {
    const { client } = mount()
    const { QueryObserver } = await import('@tanstack/react-query')
    new QueryObserver(client, {
      queryKey: ['investigation', 'inv-1'],
      retry: false,
      queryFn: () => Promise.reject(new ApiError(500, 'INTERNAL_SERVER_ERROR')),
    }).subscribe(() => undefined)
    await giveUp()
    await act(async () => void (await vi.advanceTimersByTimeAsync(2100)))
    expect(FakeEventSource.instances).toHaveLength(2)
  })

  it('does not reconnect when unmounted while recovering', async () => {
    const { unmount } = mount()
    await act(async () => {
      FakeEventSource.last.fail(true)
      unmount()
      await vi.advanceTimersByTimeAsync(40_000)
    })
    expect(FakeEventSource.instances).toHaveLength(1)
  })
})

describe('useInvestigationStream preview mode', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('listens to the preview bus, refreshes queries, reports open and closes on a terminal event', async () => {
    vi.stubEnv('VITE_PREVIEW_MOCK', 'true')
    vi.resetModules()
    const hookMod = await import('./useInvestigationStream')
    const bus = (await import('../preview/fixtures')).previewBus
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const onEvent = vi.fn()
    const { result, unmount } = renderHook(() => hookMod.useInvestigationStream('inv-1', 'LEAD', true, onEvent), { wrapper })
    expect(result.current).toBe('open')
    const evt = { type: 'phone.messageReceived', replayed: false, payload: {} }
    act(() => void bus.dispatchEvent(new CustomEvent('event', { detail: evt })))
    expect(spy).toHaveBeenCalledWith({ queryKey: ['phone', 'inv-1'] })
    expect(onEvent).toHaveBeenCalledWith(evt)
    expect(result.current).toBe('open')
    act(() => void bus.dispatchEvent(new CustomEvent('event', { detail: { ...evt, type: 'investigation.ended' } })))
    expect(result.current).toBe('closed')
    unmount()
    onEvent.mockClear()
    bus.dispatchEvent(new CustomEvent('event', { detail: evt }))
    expect(onEvent).not.toHaveBeenCalled()
  })
})
