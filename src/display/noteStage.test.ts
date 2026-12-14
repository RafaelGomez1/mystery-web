import { describe, expect, it } from 'vitest'
import { BACKLOG, diffNotes, erasingMs, finishJob, FIXED_MS, GENERAL, PACE, jobTiming, sameNotes, startJob, toMap, typingMs, type Job, type Staged, type Timing } from './noteStage'

const note = (id: string, text = id) => ({ id, text })
const timing = (ms: number): Timing => ({ ms, typeMs: 0, eraseMs: 0 })

describe('toMap and sameNotes', () => {
  it('keys characters by id and the notebook as general', () => {
    const map = toMap([{ id: 'c1', notes: [note('a')] }], [note('g')])
    expect(map).toEqual({ c1: [note('a')], [GENERAL]: [note('g')] })
  })

  it('compares ids and text, owner by owner', () => {
    const a = toMap([{ id: 'c1', notes: [note('a', 'x')] }], [])
    expect(sameNotes(a, toMap([{ id: 'c1', notes: [note('a', 'x')] }], []))).toBe(true)
    expect(sameNotes(a, toMap([{ id: 'c1', notes: [note('a', 'y')] }], []))).toBe(false)
    expect(sameNotes(a, toMap([{ id: 'c1', notes: [] }], []))).toBe(false)
    expect(sameNotes(a, toMap([], []))).toBe(false)
  })
})

describe('diffNotes', () => {
  it('finds nothing when nothing changed', () => {
    const map = toMap([{ id: 'c1', notes: [note('a')] }], [note('g')])
    expect(diffNotes(map, map)).toEqual([])
  })

  it('orders removals, then edits, then new notes, in the notebook as well', () => {
    const before = toMap([{ id: 'c1', notes: [note('a'), note('b', 'old')] }], [note('g1')])
    const after = toMap([{ id: 'c1', notes: [note('b', 'new'), note('c')] }], [note('g1'), note('g2')])
    const jobs = diffNotes(before, after)
    expect(jobs.map((j) => `${j.kind}:${j.note.id}:${j.owner}`)).toEqual(['remove:a:c1', 'edit:b:c1', 'add:g2:general', 'add:c:c1'])
    expect(jobs[1].oldText).toBe('old')
  })

  it('sees a character that appears with notes', () => {
    const jobs = diffNotes({}, toMap([{ id: 'c9', notes: [note('z')] }], []))
    expect(jobs).toEqual([{ kind: 'add', owner: 'c9', note: note('z') }])
  })
})

describe('startJob and finishJob', () => {
  const base = (): Staged => ({ notes: toMap([{ id: 'c1', notes: [note('a', 'old')] }], []), phases: {} })

  it('an added note appears with a phase, and settles', () => {
    const job: Job = { kind: 'add', owner: 'c1', note: note('b', 'hello') }
    const started = startJob(base(), job, timing(2000))
    expect(started.notes.c1.map((n) => n.id)).toEqual(['a', 'b'])
    expect(started.phases.b).toMatchObject({ kind: 'add', ms: 2000 })
    const done = finishJob(started, job)
    expect(done.notes.c1.map((n) => n.id)).toEqual(['a', 'b'])
    expect(done.phases).toEqual({})
  })

  it('does not add the same note twice, and adds to an owner with no notes yet', () => {
    const job: Job = { kind: 'add', owner: 'c1', note: note('a', 'old') }
    expect(startJob(base(), job, timing(1)).notes.c1).toHaveLength(1)
    expect(startJob(base(), { kind: 'add', owner: 'c2', note: note('x') }, timing(1)).notes.c2).toEqual([note('x')])
  })

  it('an edited note takes the new text and remembers the old', () => {
    const job: Job = { kind: 'edit', owner: 'c1', note: note('a', 'new'), oldText: 'old' }
    const started = startJob(base(), job, timing(2400))
    expect(started.notes.c1[0].text).toBe('new')
    expect(started.phases.a.oldText).toBe('old')
    expect(finishJob(started, job).phases).toEqual({})
  })

  it('a removed note stays on the board until it has been thrown away', () => {
    const job: Job = { kind: 'remove', owner: 'c1', note: note('a', 'old') }
    const started = startJob(base(), job, timing(1500))
    expect(started.notes.c1).toHaveLength(1)
    expect(started.phases.a.kind).toBe('remove')
    expect(finishJob(started, job).notes.c1).toEqual([])
  })

  it('finishing a removal for an owner that is gone is harmless', () => {
    const job: Job = { kind: 'remove', owner: 'nobody', note: note('a') }
    expect(finishJob({ notes: {}, phases: {} }, job).notes.nobody).toEqual([])
  })
})

describe('pacing', () => {
  const long = 'x'.repeat(200)
  const add: Job = { kind: 'add', owner: 'c1', note: note('a', long) }

  it('writes short notes fast enough and long ones within a cap', () => {
    expect(typingMs('hi')).toBe(450)
    expect(typingMs('x'.repeat(20))).toBe(900)
    expect(typingMs(long)).toBe(1500)
  })

  it('rubs out the old words of a notebook note in proportion, and scribbles a post-it in a fixed time', () => {
    expect(erasingMs(add)).toBe(0)
    expect(erasingMs({ kind: 'edit', owner: 'c1', note: note('a', 'new'), oldText: 'old' })).toBe(600)
    expect(erasingMs({ kind: 'remove', owner: 'c1', note: note('a') })).toBe(0)
    expect(erasingMs({ kind: 'edit', owner: GENERAL, note: note('a', 'new'), oldText: 'ab' })).toBe(700)
    expect(erasingMs({ kind: 'edit', owner: GENERAL, note: note('a', 'new') })).toBe(700)
    expect(erasingMs({ kind: 'remove', owner: GENERAL, note: note('a', 'y'.repeat(50)) })).toBe(1100)
    expect(erasingMs({ kind: 'remove', owner: GENERAL, note: note('a', long) })).toBe(1600)
  })

  it('adds the writing and the rubbing to the fixed part of each job', () => {
    expect(jobTiming(add, 0, false)).toEqual({ ms: PACE * (FIXED_MS.postit.add + 1500), typeMs: PACE * 1500, eraseMs: 0 })
    expect(jobTiming({ kind: 'remove', owner: 'c1', note: note('a', long) }, 0, false)).toEqual({ ms: PACE * FIXED_MS.postit.remove, typeMs: 0, eraseMs: 0 })
    const edit: Job = { kind: 'edit', owner: GENERAL, note: note('g', 'hi'), oldText: 'ab' }
    expect(jobTiming(edit, 0, false)).toEqual({ ms: PACE * (FIXED_MS.book.edit + 450 + 700), typeMs: PACE * 450, eraseMs: PACE * 700 })
  })

  it('halves a long backlog, and is quick under reduced motion', () => {
    const full = jobTiming(add, BACKLOG, false)
    expect(jobTiming(add, BACKLOG + 1, false)).toEqual({ ms: full.ms / 2, typeMs: full.typeMs / 2, eraseMs: 0 })
    expect(jobTiming(add, 9, true)).toEqual({ ms: 350, typeMs: 0, eraseMs: 0 })
  })
})
