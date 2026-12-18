import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { endingGate } from '../accusation/endingGate'
import { ApiError, withSeat } from '../api/client'
import { config } from '../config'
import { previewBus } from '../preview/fixtures'
import type { SeatRole } from '../seat/seatStore'

export type StreamState = 'connecting' | 'open' | 'closed'

export type StreamEvent = { type: string; replayed: boolean; payload: Record<string, unknown> }

export const EVENT_TYPES = [
  'investigation.introStarted',
  'stage.unlocked',
  'stage.hintRevealed',
  'stage.solutionRevealed',
  'phone.messageReceived',
  'phone.callReceived',
  'board.noteAdded',
  'board.noteEdited',
  'board.noteRemoved',
  'member.joined',
  'member.removed',
  'accusation.started',
  'accusation.failed',
  'accusation.attemptsExhausted',
  'accusation.succeeded',
  'investigation.ended',
  'investigation.canceled',
] as const

export const TERMINAL_EVENTS = new Set(['investigation.ended', 'investigation.canceled'])

/**
 * One SSE stream per seat. Events only say "something changed": they invalidate queries and REST
 * reads stay the source of truth. Stops on a terminal event and never reconnects after it.
 * `onEvent` is for feedback only (animation, sound, view changes) and receives the `replayed` flag.
 * On the phones (Lead, detective) a live end of the case, and whatever follows it, waits for the Display's moment.
 */
export function useInvestigationStream(
  investigationId: string,
  role: SeatRole,
  enabled: boolean,
  onEvent?: (event: StreamEvent) => void,
): StreamState {
  const queryClient = useQueryClient()
  const [state, setState] = useState<StreamState>('connecting')
  const lastSequence = useRef<number | undefined>(undefined)
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  })

  useEffect(() => {
    if (!enabled) return
    const refresh = (type: string) => {
      if (type.startsWith('phone.')) void queryClient.invalidateQueries({ queryKey: ['phone', investigationId] })
      else if (type.startsWith('member.')) void queryClient.invalidateQueries({ queryKey: ['members', investigationId] })
      else if (type.startsWith('board.')) void queryClient.invalidateQueries({ queryKey: ['board', investigationId] })
      else void queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] })
      if (type === 'stage.unlocked') void queryClient.invalidateQueries({ queryKey: ['evidences', investigationId] })
      // The Display's read of the scene (phase and signed url) follows the same two events.
      if (type === 'investigation.introStarted' || type === 'stage.unlocked') void queryClient.invalidateQueries({ queryKey: ['intro', investigationId] })
    }

    let disposed = false
    // Set while the end of the case is held back: later events queue behind it, in order.
    let held: Promise<void> | undefined
    const deliver = (event: StreamEvent) => {
      const run = () => {
        if (disposed) return
        refresh(event.type)
        onEventRef.current?.(event)
        if (TERMINAL_EVENTS.has(event.type)) setState('closed')
      }
      const kind = event.type === 'accusation.succeeded' ? 'solved' : event.type === 'accusation.attemptsExhausted' ? 'exhausted' : null
      if (kind && !event.replayed && role !== 'DISPLAY') held = endingGate(queryClient, investigationId, kind)
      if (held) held = held.then(run)
      else run()
    }

    if (config.previewMock) {
      const listener = (e: Event) => deliver((e as CustomEvent<StreamEvent>).detail)
      previewBus.addEventListener('event', listener)
      return () => {
        disposed = true
        previewBus.removeEventListener('event', listener)
      }
    }

    let source: EventSource | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    let stopped = false

    const handle = (type: string) => (event: MessageEvent<string>) => {
      let data: { sequence?: number; replayed?: boolean; payload?: Record<string, unknown> }
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }
      if (typeof data.sequence === 'number') lastSequence.current = data.sequence
      // The source is closed on arrival, even when the event is held: the server ends the stream right after it.
      if (TERMINAL_EVENTS.has(type)) {
        stopped = true
        source?.close()
      }
      // A replayed event only refreshes state: callers must not animate or play sound for it.
      deliver({ type, replayed: data.replayed === true, payload: data.payload ?? {} })
    }

    // The browser gave up on the stream. A seat call that answers 401, 403 or 404 means the seat is gone
    // (abandoned, removed, replaced): stop for good. Anything else (network drop, server restart) is
    // retried with backoff, so an unattended screen recovers by itself.
    const recover = async () => {
      await queryClient.refetchQueries({ queryKey: ['investigation', investigationId] })
      if (stopped) return
      const error = queryClient.getQueryState(['investigation', investigationId])?.error
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        stopped = true
        setState('closed')
        return
      }
      attempts += 1
      retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempts))
    }

    function connect() {
      if (stopped) return
      const query = lastSequence.current === undefined ? '' : `?lastEventId=${lastSequence.current}`
      const url = withSeat(`/v1/api/investigations/${investigationId}/events${query}`, role)
      const es = new EventSource(`${config.apiBaseUrl}${url}`, { withCredentials: true })
      source = es
      es.onopen = () => {
        attempts = 0
        setState('open')
      }
      for (const type of EVENT_TYPES) es.addEventListener(type, handle(type) as EventListener)
      es.onerror = () => {
        setState('connecting')
        if (es.readyState === EventSource.CLOSED) void recover()
      }
    }

    connect()
    return () => {
      disposed = true
      stopped = true
      clearTimeout(retry)
      source?.close()
    }
  }, [investigationId, role, enabled, queryClient])

  // Preview has no network: the stream counts as open until a terminal event closes it.
  return config.previewMock && state !== 'closed' ? 'open' : state
}
