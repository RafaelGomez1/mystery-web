import type { BoardNote, BoardNotes, Character } from '../api/client'

export type ViewId = 'board' | 'evidences'
export const VIEWS: readonly ViewId[] = ['board', 'evidences']

export type TakeoverKind = 'hint' | 'solution' | 'wrong' | 'solved'

export const IDLE_RETURN_MS = 60_000
export const INPUT_GRACE_MS = 10_000
export const TAKEOVER_MS = 6_000

/** How long a takeover stays: short messages 6 s, long hints and solutions longer (up to 20 s). */
export function takeoverMs(kind: TakeoverKind, text = ''): number {
  if (kind === 'hint' || kind === 'solution') return Math.min(20_000, Math.max(TAKEOVER_MS, 4_000 + text.length * 60))
  return TAKEOVER_MS
}

export type Reaction = { view: ViewId; takeover?: undefined } | { takeover: TakeoverKind; view?: undefined }

/**
 * What the wall should do when an event arrives. A replayed event never moves the view. Recent
 * controller input holds it back (`null` here); the caller queues the reaction until the grace ends,
 * so someone reading is not interrupted and the room still sees what happened.
 */
export function reactionFor(
  event: { type: string; replayed: boolean },
  now: number,
  lastInput: number,
): Reaction | null {
  if (event.replayed) return null
  if (now - lastInput < INPUT_GRACE_MS) return null
  switch (event.type) {
    case 'stage.unlocked':
      return { view: 'evidences' }
    case 'stage.hintRevealed':
      return { takeover: 'hint' }
    case 'stage.solutionRevealed':
      return { takeover: 'solution' }
    case 'accusation.failed':
    case 'accusation.attemptsExhausted':
      return { takeover: 'wrong' }
    case 'accusation.succeeded':
      return { takeover: 'solved' }
    default:
      return null
  }
}

export type Column = { id: string; name: string; imageUrl?: string; notes: BoardNote[] }

/**
 * One column per character, always in the order of the characters read, so columns never reshuffle
 * when a note arrives. The board lists only characters that already have a note: the rest are bare
 * photos. Names come from the board, portraits from the characters read.
 */
export function buildColumns(characters: Character[], board: BoardNotes | undefined): Column[] {
  const byId = new Map((board?.characterNotes ?? []).map((c) => [c.characterId, c]))
  const columns: Column[] = characters.map((c) => ({
    id: c.id,
    name: byId.get(c.id)?.name ?? c.name,
    imageUrl: c.imageUrl,
    notes: byId.get(c.id)?.notes ?? [],
  }))
  // A board character the characters read does not know still keeps its notes (no portrait).
  for (const c of board?.characterNotes ?? []) {
    if (!characters.some((x) => x.id === c.characterId)) {
      columns.push({ id: c.characterId, name: c.name, notes: c.notes })
    }
  }
  return columns
}

export function pagesOf<T>(items: T[], perPage: number): T[][] {
  const size = Math.max(1, Math.floor(perPage))
  const pages: T[][] = []
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size))
  return pages.length ? pages : [[]]
}

export function pageOfColumn(columns: Column[], perPage: number, id: string): number {
  const index = columns.findIndex((c) => c.id === id)
  return index < 0 ? 0 : Math.floor(index / Math.max(1, Math.floor(perPage)))
}

export const MIN_BOARD_SCALE = 0.7
export const BOARD_SCALE_STEP = 0.05

/** Next shrink step when the page overflows: smaller type first, then fewer characters per page. */
export function shrink(fit: { scale: number; perPage: number }): { scale: number; perPage: number } | null {
  if (fit.scale - BOARD_SCALE_STEP >= MIN_BOARD_SCALE - 1e-9) {
    return { scale: Math.round((fit.scale - BOARD_SCALE_STEP) * 100) / 100, perPage: fit.perPage }
  }
  if (fit.perPage > 1) return { scale: 1, perPage: fit.perPage - 1 }
  return null
}

/** Ids of the columns whose notes differ between two board reads (added, edited or removed). */
export function changedColumns(before: Column[], after: Column[]): string[] {
  const sig = (c: Column) => c.notes.map((n) => `${n.id}:${n.text}`).join('|')
  const old = new Map(before.map((c) => [c.id, sig(c)]))
  return after.filter((c) => old.has(c.id) && old.get(c.id) !== sig(c)).map((c) => c.id)
}
