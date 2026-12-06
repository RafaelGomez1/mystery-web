import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { config } from '../config'

export type StreamState = 'connecting' | 'open' | 'closed'

const EVENT_TYPES = [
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
  'accusation.failed',
  'accusation.attemptsExhausted',
  'accusation.succeeded',
  'investigation.ended',
  'investigation.canceled',
] as const

const TERMINAL = new Set(['investigation.ended', 'investigation.canceled'])

/**
 * One SSE stream per seat. Events only say "something changed": they invalidate queries and REST
 * reads stay the source of truth. Stops on a terminal event and never reconnects after it.
 */
export function useInvestigationStream(investigationId: string, enabled: boolean): StreamState {
  const queryClient = useQueryClient()
  const [state, setState] = useState<StreamState>('connecting')
  const lastSequence = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!enabled || config.previewMock) return
    const query = lastSequence.current === undefined ? '' : `?lastEventId=${lastSequence.current}`
    const source = new EventSource(`${config.apiBaseUrl}/v1/api/investigations/${investigationId}/events${query}`, {
      withCredentials: true,
    })
    source.onopen = () => setState('open')

    const handle = (type: string) => (event: MessageEvent<string>) => {
      let data: { sequence?: number; replayed?: boolean }
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }
      if (typeof data.sequence === 'number') lastSequence.current = data.sequence
      // A replayed event only refreshes state: no animation or sound will hang off it later.
      if (type.startsWith('phone.')) void queryClient.invalidateQueries({ queryKey: ['phone', investigationId] })
      else if (type.startsWith('member.')) void queryClient.invalidateQueries({ queryKey: ['members', investigationId] })
      else void queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] })
      if (type === 'stage.unlocked') void queryClient.invalidateQueries({ queryKey: ['evidences', investigationId] })
      if (TERMINAL.has(type)) {
        source.close()
        setState('closed')
      }
    }
    for (const type of EVENT_TYPES) source.addEventListener(type, handle(type) as EventListener)

    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) {
        setState('closed')
        // The browser gave up: re-read the state, a 401 there shows the "abandoned" screen.
        void queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] })
      } else {
        setState('connecting')
      }
    }
    return () => source.close()
  }, [investigationId, enabled, queryClient])

  return config.previewMock ? 'open' : state
}
