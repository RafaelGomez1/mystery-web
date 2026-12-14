import type { BoardNote } from '../api/client'

/**
 * What the desk shows while notes are being written, rewritten and thrown away. Pure, so the choreography is
 * unit-tested: two board reads become a list of jobs, a job has a start state and an end state, and a queue
 * paces them. The component only runs the clock.
 */

export const GENERAL = 'general'

/** Notes by owner: a character id, or `general` for the notebook. */
export type NoteMap = Record<string, BoardNote[]>

export type JobKind = 'add' | 'edit' | 'remove'
export type Job = { kind: JobKind; owner: string; note: BoardNote; oldText?: string }

/** How long a job takes in all, and how much of that is writing and rubbing out (both follow the text). */
export type Timing = { ms: number; typeMs: number; eraseMs: number }
/** What a note on screen is doing right now. */
export type Phase = Timing & { kind: JobKind; oldText?: string }
export type Staged = { notes: NoteMap; phases: Record<string, Phase> }

/**
 * The fixed part of each job, on top of its writing and rubbing time. Post-it: the pad comes in, the sheet is
 * peeled off and stuck (add); the marker comes and goes (edit); the whole throw into the basket (remove).
 * Notebook: the pencil or the eraser comes and goes, the crumbs are brushed off, the lines close up.
 */
export const FIXED_MS: Record<'postit' | 'book', Record<JobKind, number>> = {
  postit: { add: 2200, edit: 900, remove: 2400 },
  book: { add: 700, edit: 1300, remove: 1300 },
}
/** More than this many waiting: play faster so the desk never lags far behind the story. */
export const BACKLOG = 4
/** Every note job, writing included, plays at this fraction of the times above: the room should not wait for a note. */
export const PACE = 0.6

export function toMap(owners: { id: string; notes: BoardNote[] }[], general: BoardNote[]): NoteMap {
  const map: NoteMap = { [GENERAL]: general }
  for (const o of owners) map[o.id] = o.notes
  return map
}

/** Removals first (they clear room), then edits, then new notes, each in board order. */
export function diffNotes(before: NoteMap, after: NoteMap): Job[] {
  const jobs: Record<JobKind, Job[]> = { remove: [], edit: [], add: [] }
  const owners = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const owner of owners) {
    const was = new Map((before[owner] ?? []).map((n) => [n.id, n]))
    const now = new Map((after[owner] ?? []).map((n) => [n.id, n]))
    for (const [id, note] of was) if (!now.has(id)) jobs.remove.push({ kind: 'remove', owner, note })
    for (const [id, note] of now) {
      const old = was.get(id)
      if (!old) jobs.add.push({ kind: 'add', owner, note })
      else if (old.text !== note.text) jobs.edit.push({ kind: 'edit', owner, note, oldText: old.text })
    }
  }
  return [...jobs.remove, ...jobs.edit, ...jobs.add]
}

function withNotes(state: Staged, owner: string, notes: BoardNote[]): NoteMap {
  return { ...state.notes, [owner]: notes }
}

/** The state when a job begins: a new note appears blank, an edited note keeps its old text to rub or cross out. */
export function startJob(state: Staged, job: Job, timing: Timing): Staged {
  const list = state.notes[job.owner] ?? []
  const phase: Phase = { kind: job.kind, oldText: job.oldText, ...timing }
  const phases = { ...state.phases, [job.note.id]: phase }
  if (job.kind === 'add') {
    return { notes: withNotes(state, job.owner, list.some((n) => n.id === job.note.id) ? list : [...list, job.note]), phases }
  }
  if (job.kind === 'edit') {
    return { notes: withNotes(state, job.owner, list.map((n) => (n.id === job.note.id ? job.note : n))), phases }
  }
  return { notes: state.notes, phases }
}

/** The state when it ends: writing and rewriting settle; a thrown-away note leaves the board for good. */
export function finishJob(state: Staged, job: Job): Staged {
  const phases = { ...state.phases }
  delete phases[job.note.id]
  if (job.kind !== 'remove') return { notes: state.notes, phases }
  const list = state.notes[job.owner] ?? []
  return { notes: withNotes(state, job.owner, list.filter((n) => n.id !== job.note.id)), phases }
}

/** Writing speed: a short note is never a flash, a long one never crawls. */
export function typingMs(text: string): number {
  return Math.min(1500, Math.max(450, text.length * 45))
}

/** Rubbing out with the eraser (notebook) or scribbling over with the marker (post-it). */
export function erasingMs(job: Job): number {
  if (job.kind === 'add') return 0
  if (job.owner !== GENERAL) return job.kind === 'edit' ? 600 : 0
  const old = job.kind === 'edit' ? (job.oldText ?? '') : job.note.text
  return Math.min(1600, Math.max(700, old.length * 22))
}

export function jobTiming(job: Job, backlog: number, reduced: boolean): Timing {
  if (reduced) return { ms: 350, typeMs: 0, eraseMs: 0 }
  const scale = backlog > BACKLOG ? PACE / 2 : PACE
  const typeMs = job.kind === 'remove' ? 0 : typingMs(job.note.text)
  const eraseMs = erasingMs(job)
  const fixed = FIXED_MS[job.owner === GENERAL ? 'book' : 'postit'][job.kind]
  return { ms: Math.round((fixed + typeMs + eraseMs) * scale), typeMs: Math.round(typeMs * scale), eraseMs: Math.round(eraseMs * scale) }
}

export function sameNotes(a: NoteMap, b: NoteMap): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    const x = a[key] ?? []
    const y = b[key] ?? []
    if (x.length !== y.length || x.some((n, i) => n.id !== y[i].id || n.text !== y[i].text)) return false
  }
  return true
}
