import { describe, expect, it } from 'vitest'
import type { BoardNotes, Character } from '../api/client'
import {
  buildColumns,
  changedColumns,
  INPUT_GRACE_MS,
  pageOfColumn,
  pagesOf,
  reactionFor,
  shrink,
  takeoverMs,
} from './displayModel'

const chars: Character[] = [
  { id: 'a', name: 'Ana', imageUrl: 'a.png' },
  { id: 'b', name: 'Bruno', imageUrl: 'b.png' },
  { id: 'c', name: 'Carla', imageUrl: 'c.png' },
]
const board = (order: string[]): BoardNotes => ({
  generalNotes: [],
  characterNotes: order.map((id) => ({ characterId: id, name: id.toUpperCase(), notes: [{ id: `n-${id}`, text: `nota ${id}` }] })),
})

describe('reactionFor', () => {
  const idle = -Infinity
  it('takes over for hint, solution, wrong and solved', () => {
    expect(reactionFor({ type: 'stage.hintRevealed', replayed: false }, 0, idle)).toEqual({ takeover: 'hint' })
    expect(reactionFor({ type: 'stage.solutionRevealed', replayed: false }, 0, idle)).toEqual({ takeover: 'solution' })
    expect(reactionFor({ type: 'accusation.failed', replayed: false }, 0, idle)).toEqual({ takeover: 'wrong' })
    expect(reactionFor({ type: 'accusation.attemptsExhausted', replayed: false }, 0, idle)).toEqual({ takeover: 'wrong' })
    expect(reactionFor({ type: 'accusation.succeeded', replayed: false }, 0, idle)).toEqual({ takeover: 'solved' })
  })
  it('shows the evidences when a stage unlocks', () => {
    expect(reactionFor({ type: 'stage.unlocked', replayed: false }, 0, idle)).toEqual({ view: 'evidences' })
  })
  it('stays put for board, phone and member events', () => {
    for (const type of ['board.noteAdded', 'phone.callReceived', 'member.joined']) {
      expect(reactionFor({ type, replayed: false }, 0, idle)).toBeNull()
    }
  })
  it('never reacts to a replayed event', () => {
    expect(reactionFor({ type: 'stage.hintRevealed', replayed: true }, 0, idle)).toBeNull()
  })
  it('waits while someone used the controller in the last 10 seconds', () => {
    const now = 100_000
    expect(reactionFor({ type: 'stage.hintRevealed', replayed: false }, now, now - INPUT_GRACE_MS + 1)).toBeNull()
    expect(reactionFor({ type: 'stage.hintRevealed', replayed: false }, now, now - INPUT_GRACE_MS)).toEqual({ takeover: 'hint' })
  })
})

describe('buildColumns', () => {
  it('keeps the order of the characters read whatever order the board lists them in', () => {
    expect(buildColumns(chars, board(['c', 'a'])).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(buildColumns(chars, board(['a', 'c'])).map((c) => c.id)).toEqual(['a', 'b', 'c'])
  })
  it('merges the portrait from the characters and the name from the board', () => {
    const [a, b] = buildColumns(chars, board(['a']))
    expect(a).toMatchObject({ name: 'A', imageUrl: 'a.png', notes: [{ id: 'n-a' }] })
    expect(b).toMatchObject({ name: 'Bruno', imageUrl: 'b.png', notes: [] })
  })
  it('works before the board is read', () => {
    expect(buildColumns(chars, undefined).every((c) => c.notes.length === 0)).toBe(true)
  })
  it('keeps notes of a board character the characters read does not know', () => {
    const cols = buildColumns(chars.slice(0, 1), board(['a', 'z']))
    expect(cols.map((c) => c.id)).toEqual(['a', 'z'])
    expect(cols[1].imageUrl).toBeUndefined()
  })
})

describe('paging and fitting', () => {
  it('pages in fixed groups and finds the page of a character', () => {
    const cols = buildColumns(chars, undefined)
    expect(pagesOf(cols, 2).map((p) => p.length)).toEqual([2, 1])
    expect(pagesOf([], 3)).toEqual([[]])
    expect(pageOfColumn(cols, 2, 'c')).toBe(1)
    expect(pageOfColumn(cols, 2, 'a')).toBe(0)
    expect(pageOfColumn(cols, 2, 'missing')).toBe(0)
  })
  it('shrinks the type first, never below 0.7, then drops a character per page', () => {
    let fit: { scale: number; perPage: number } | null = { scale: 1, perPage: 3 }
    const seen: number[] = []
    while (fit) {
      seen.push(fit.scale)
      if (fit.scale === 0.7) break
      fit = shrink(fit)
    }
    expect(seen).toEqual([1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7])
    expect(shrink({ scale: 0.7, perPage: 3 })).toEqual({ scale: 1, perPage: 2 })
    expect(shrink({ scale: 0.7, perPage: 1 })).toBeNull()
  })
  it('reports which columns changed so the board can jump to them', () => {
    const before = buildColumns(chars, board(['a']))
    const after = buildColumns(chars, { generalNotes: [], characterNotes: [{ characterId: 'b', name: 'B', notes: [{ id: 'x', text: 'x' }] }, { characterId: 'a', name: 'A', notes: [{ id: 'n-a', text: 'nota a' }] }] })
    expect(changedColumns(before, after)).toEqual(['b'])
  })
})

describe('takeoverMs', () => {
  it('keeps short messages at 6 s and gives long hints more time, capped at 20 s', () => {
    expect(takeoverMs('wrong')).toBe(6000)
    expect(takeoverMs('hint', 'Mira la hora.')).toBe(6000)
    expect(takeoverMs('hint', 'x'.repeat(100))).toBe(10_000)
    expect(takeoverMs('solution', 'x'.repeat(5000))).toBe(20_000)
  })
})
