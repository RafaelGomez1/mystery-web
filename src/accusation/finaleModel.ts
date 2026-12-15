/** How the case ended: the culprit named (`solved`) or the three attempts used up (`exhausted`). */
export type FinaleKind = 'solved' | 'exhausted'

/** The walkthrough as paragraphs: one per line, blank lines dropped. */
export function paragraphs(text = ''): string[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
}

/** "A, B y C": names as one phrase, in the UI's language. */
export function nameList(names: readonly string[], locale = 'es'): string {
  if (names.length < 2) return names.join('')
  try {
    return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names)
  } catch {
    return `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`
  }
}

/** The report types itself out quicker than anyone reads, so the room reads along and never waits on it. */
export const TYPE_PER_SECOND = 45
/** About how fast a text is read aloud to a room. */
export const READ_PER_SECOND = 17
/** Each paragraph stays alone until it could be read aloud, 4 to 12 s in all. */
export function readMs(text: string): number {
  return Math.min(12_000, Math.max(4_000, (text.length / READ_PER_SECOND) * 1000))
}

/** The finale reads the culprit; past this the moment goes on with what it has, never holding the wall. */
export const FINALE_READY_MS = 4_000
