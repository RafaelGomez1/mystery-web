import { describe, expect, it } from 'vitest'
import type { BoardNotes, Character } from '../api/client'
import {
  buildColumns,
  INPUT_GRACE_MS,
  reactionFor,
  promptSize,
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

describe('promptSize', () => {
  it('steps the question down with its length so the whole of it stays readable', () => {
    expect(promptSize('Corto')).toBe('xl')
    expect(promptSize('x'.repeat(100))).toBe('lg')
    expect(promptSize('x'.repeat(200))).toBe('md')
    expect(promptSize('x'.repeat(400))).toBe('sm')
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
