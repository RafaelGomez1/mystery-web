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

/** What a note on screen is doing right now. */
export type Phase = { kind: JobKind; oldText?: string; ms: number; typeMs: number }
export type Staged = { notes: NoteMap; phases: Record<string, Phase> }

export const JOB_MS: Record<JobKind, number> = { add: 2000, edit: 2400, remove: 1500 }
/** More than this many waiting: play faster so the desk never lags far behind the story. */
export const BACKLOG = 4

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

/** The state when a job begins: a new note appears blank, an edited note keeps its old text to cross out. */
export function startJob(state: Staged, job: Job, ms: number): Staged {
  const list = state.notes[job.owner] ?? []
  const phase: Phase = { kind: job.kind, oldText: job.oldText, ms, typeMs: typingMs(job, ms) }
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

export function jobMs(job: Job, backlog: number, reduced: boolean): number {
  if (reduced) return 350
  const ms = JOB_MS[job.kind]
  return backlog > BACKLOG ? Math.round(ms * 0.5) : ms
}

/** Writing speed for the typed text: its length gets most of the job, but never crawls or flashes. */
export function typingMs(job: Job, ms: number): number {
  const share = job.kind === 'edit' ? 0.5 : 0.65
  const chars = job.note.text.length
  return Math.min(ms * share, Math.max(450, chars * 45))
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
