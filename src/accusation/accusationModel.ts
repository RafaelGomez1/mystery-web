import type { Character } from '../api/client'

export const MAX_ATTEMPTS = 3

/** What the last accusation event said. `fresh` is false for a replayed event: show the result, never animate it. */
export type Verdict = { kind: 'wrong' | 'solved' | 'exhausted'; characterId: string; fresh: boolean }

type EventLike = { type: string; replayed: boolean; payload: Record<string, unknown> }

/** The verdict an accusation event carries, or null for any other event. */
export function verdictFor(event: EventLike): Verdict | null {
  const characterId = typeof event.payload.characterId === 'string' ? event.payload.characterId : undefined
  if (!characterId) return null
  switch (event.type) {
    case 'accusation.failed':
      return { kind: 'wrong', characterId, fresh: !event.replayed }
    case 'accusation.attemptsExhausted':
      return { kind: 'exhausted', characterId, fresh: !event.replayed }
    case 'accusation.succeeded':
      return { kind: 'solved', characterId, fresh: !event.replayed }
    default:
      return null
  }
}

/** The wrongly accused: the state is the source of truth, a live verdict covers the moment before it is read again. */
export function accusedIds(fromState: readonly string[] | undefined, verdict: Verdict | null): string[] {
  const ids = [...new Set(fromState ?? [])]
  if (verdict && verdict.kind !== 'solved' && !ids.includes(verdict.characterId)) ids.push(verdict.characterId)
  return ids
}

/** Every attempt used, whichever way the state says it. */
export function attemptsLeftOf(left: number | undefined, accused: readonly string[]): number {
  return Math.max(0, Math.min(left ?? MAX_ATTEMPTS - accused.length, MAX_ATTEMPTS))
}

/** Columns for the wall grid: few portraits stay large, many fit two rows. */
export function columnsFor(count: number): number {
  if (count <= 4) return Math.max(count, 1)
  if (count <= 6) return 3
  if (count <= 8) return 4
  return 5
}

/** Fit mode: one row up to five suspects, then two rows. */
export function fitColumnsFor(count: number): number {
  return count <= 5 ? Math.max(count, 1) : Math.ceil(count / 2)
}

export function characterById(characters: readonly Character[], id: string | undefined): Character | undefined {
  return id ? characters.find((c) => c.id === id) : undefined
}
