import { READ_PER_SECOND, readMs, TYPE_PER_SECOND } from '../accusation/finaleModel'
import type { BoardNote, BoardNotes, Character } from '../api/client'

export type ViewId = 'board' | 'evidences' | 'accusation'
export const VIEWS: readonly ViewId[] = ['board', 'evidences', 'accusation']

/** The accusation view exists only once the Lead has opened the accusation. */
const BEFORE_ACCUSATION: readonly ViewId[] = VIEWS.slice(0, 2)
/** The number key of each view, by position. 3 is the phone's for the whole game, so the accusation takes 4. */
export const VIEW_KEYS = ['1', '2', '4']
export const PHONE_KEY = '3'

export function viewsFor(started: boolean): readonly ViewId[] {
  return started ? VIEWS : BEFORE_ACCUSATION
}

/** The view a number key opens right now, if any. */
export function viewForKey(key: string, views: readonly ViewId[]): ViewId | undefined {
  return views[VIEW_KEYS.indexOf(key)]
}

/** Where the wall rests: the suspects once the accusation has started, otherwise the board. */
export function homeView(started: boolean): ViewId {
  return started ? 'accusation' : 'board'
}

/** The three tape moments: a stage torn open, a solution peeled open, the scene taped off for the accusation. */
export type MomentKind = 'unlock' | 'solution' | 'accusation'

export const IDLE_RETURN_MS = 60_000
export const INPUT_GRACE_MS = 4_000
/** How long a peek at another view stays before the wall returns to where it was, counted from the end of its moments. */
export const PEEK_MS = 6_000

/** The stage's solution: the answer alone, then its walkthrough typed out with a short breath between paragraphs. */
export const ANSWER_MS = 1_000
export const BREATH_MS = 600
/** The whole text then stays until it could be read aloud, and never less than this. */
export const HOLD_MS = 8_000
/** A stage without a walkthrough: the answer is all there is to read. */
export const ANSWER_ONLY_MS = 10_000

/**
 * How long each paragraph of a walkthrough takes, and the whole telling from the answer to the end. Known before it
 * starts, so the timer bar is true from the first second. A text that `scrolls` cannot be read back at the end, so
 * there each paragraph waits until it could be read.
 */
export function solutionPace(walk: readonly string[], scrolls: boolean): { paragraphs: number[]; total: number } {
  if (walk.length === 0) return { paragraphs: [], total: ANSWER_ONLY_MS }
  const paragraphs = walk.map((p) => (scrolls ? readMs(p) : (p.length / TYPE_PER_SECOND) * 1000 + BREATH_MS))
  const telling = paragraphs.reduce((ms, p) => ms + p, 0)
  const reading = (walk.join(' ').length / READ_PER_SECOND) * 1000
  return { paragraphs, total: ANSWER_MS + telling + Math.max(HOLD_MS, reading - telling) }
}

/** `stay`: the view change is permanent (the accusation), not a peek that returns by itself. */
const ACCUSATION_EVENTS = new Set(['accusation.started', 'accusation.failed', 'accusation.succeeded', 'accusation.attemptsExhausted'])

export type Reaction =
  | { view: ViewId; stay?: boolean; moment?: MomentKind }
  | { moment: MomentKind; view?: undefined; stay?: undefined }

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
  // The accusation is the moment of the whole game: it never waits for someone to stop pressing buttons.
  if (event.type === 'accusation.started') return { view: 'accusation', stay: true, moment: 'accusation' }
  if (ACCUSATION_EVENTS.has(event.type)) return { view: 'accusation', stay: true }
  if (now - lastInput < INPUT_GRACE_MS) return null
  switch (event.type) {
    case 'stage.unlocked':
      return { view: 'evidences', moment: 'unlock' }
    case 'stage.solutionRevealed':
      return { moment: 'solution' }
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

/** Long questions step down in size instead of being cut: the whole question is always readable. */
export function promptSize(text: string): 'xl' | 'lg' | 'md' | 'sm' {
  const n = text.length
  return n <= 70 ? 'xl' : n <= 160 ? 'lg' : n <= 240 ? 'md' : 'sm'
}

export { paragraphs } from '../accusation/finaleModel'
