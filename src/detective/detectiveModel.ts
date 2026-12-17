export type DetectiveTab = 'evidence' | 'suspects'
export const TABS: readonly DetectiveTab[] = ['evidence', 'suspects']

export type Outcome = { kind: 'wrong' | 'solved'; characterId?: string }

/**
 * A "new" dot on the Evidencias tab: a stage, hint or solution changed while Sospechosos is in front. A replayed event only
 * refreshes state.
 */
export function marksEvidenceAsNew(event: { type: string; replayed: boolean }, tab: DetectiveTab): boolean {
  if (event.replayed || tab === 'evidence') return false
  return event.type === 'stage.unlocked' || event.type === 'stage.hintRevealed' || event.type === 'stage.solutionRevealed'
}

/** The screen-reader phrase for an event, or null when nothing should be announced (replayed events are silent). */
export function announcementKey(event: { type: string; replayed: boolean }): string | null {
  if (event.replayed) return null
  switch (event.type) {
    case 'stage.unlocked':
      return 'detective.announce.stage'
    case 'stage.hintRevealed':
      return 'detective.announce.hint'
    case 'stage.solutionRevealed':
      return 'detective.announce.solution'
    case 'accusation.failed':
    case 'accusation.attemptsExhausted':
      return 'detective.announce.wrong'
    case 'accusation.succeeded':
      return 'detective.announce.solved'
    default:
      return null
  }
}

/** The stamp sheet for an accusation. Detectives get no `attemptsLeft`, so none is ever shown. */
export function outcomeFor(event: { type: string; replayed: boolean; payload: Record<string, unknown> }): Outcome | null {
  if (event.replayed) return null
  const characterId = typeof event.payload.characterId === 'string' ? event.payload.characterId : undefined
  if (event.type === 'accusation.failed' || event.type === 'accusation.attemptsExhausted') return { kind: 'wrong', characterId }
  if (event.type === 'accusation.succeeded') return { kind: 'solved', characterId }
  return null
}

/** Read the invite code from `#code=…` (percent-encoded). Parsed by hand: a `+` in a signed code must stay a `+`. */
export function codeFromHash(hash: string): string | undefined {
  for (const part of hash.replace(/^#/, '').split('&')) {
    const [key, ...rest] = part.split('=')
    if (key === 'code' && rest.length > 0) {
      try {
        return decodeURIComponent(rest.join('=')).trim() || undefined
      } catch {
        return undefined
      }
    }
  }
  return undefined
}
