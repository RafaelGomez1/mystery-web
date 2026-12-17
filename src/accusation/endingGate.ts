import type { QueryClient } from '@tanstack/react-query'
import type { InvestigationState } from '../api/client'
import type { FinaleKind } from './finaleModel'

/**
 * How long the Lead and the detectives are kept from the end of the case, so it lands with the cell slam on the
 * Display (`FinaleMoment` after its wait in `DisplayLive`; three misses settle a second longer there).
 */
export const ENDING_HOLD_MS: Record<FinaleKind, number> = { solved: 4_700, exhausted: 5_800 }

const gates = new WeakMap<QueryClient, Map<string, Promise<void>>>()

/** The one wait for this case's ending, started by whoever learns of it first: the live event or a state read. */
export function endingGate(client: QueryClient, investigationId: string, kind: FinaleKind): Promise<void> {
  const open = gates.get(client) ?? new Map<string, Promise<void>>()
  gates.set(client, open)
  const gate = open.get(investigationId) ?? new Promise<void>((resolve) => setTimeout(resolve, ENDING_HOLD_MS[kind]))
  open.set(investigationId, gate)
  return gate
}

/**
 * For a phone's investigation read: an end that arrives while the screen is up waits for the gate, so nothing on it
 * gives the culprit away early. A first read (a reload) is never held.
 */
export async function holdEnding(client: QueryClient, investigationId: string, next: InvestigationState): Promise<InvestigationState> {
  const before = client.getQueryData<InvestigationState>(['investigation', investigationId])
  // A case closed before anyone was accused has no moment on the wall to wait for.
  if (next.status === 'FINISHED' && next.accusationStartedAt && before && before.status !== 'FINISHED') {
    await endingGate(client, investigationId, next.accusationAttemptsLeft === 0 ? 'exhausted' : 'solved')
  }
  return next
}
