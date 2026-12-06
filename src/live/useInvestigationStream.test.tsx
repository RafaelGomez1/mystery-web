import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
