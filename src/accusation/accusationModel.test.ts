import { describe, expect, it } from 'vitest'
import { accusedIds, attemptsLeftOf, characterById, columnsFor, fitColumnsFor, verdictFor } from './accusationModel'

const ev = (type: string, payload: Record<string, unknown> = { characterId: 'c1' }, replayed = false) => ({ type, replayed, payload })

describe('verdictFor', () => {
  it('maps the three accusation events and marks replayed ones as not fresh', () => {
    expect(verdictFor(ev('accusation.failed'))).toEqual({ kind: 'wrong', characterId: 'c1', fresh: true })
    expect(verdictFor(ev('accusation.attemptsExhausted'))).toEqual({ kind: 'exhausted', characterId: 'c1', fresh: true })
    expect(verdictFor(ev('accusation.succeeded', { characterId: 'c3' }, true))).toEqual({ kind: 'solved', characterId: 'c3', fresh: false })
  })
  it('ignores other events and accusations without a character', () => {
    expect(verdictFor(ev('stage.unlocked'))).toBeNull()
    expect(verdictFor(ev('accusation.started'))).toBeNull()
    expect(verdictFor(ev('accusation.failed', {}))).toBeNull()
    expect(verdictFor(ev('accusation.failed', { characterId: 7 }))).toBeNull()
  })
})

describe('accusedIds', () => {
  it('takes the state as the source of truth and adds a live wrong verdict once', () => {
    expect(accusedIds(['c1'], null)).toEqual(['c1'])
    expect(accusedIds(['c1'], { kind: 'wrong', characterId: 'c2', fresh: true })).toEqual(['c1', 'c2'])
    expect(accusedIds(['c1', 'c2'], { kind: 'wrong', characterId: 'c2', fresh: true })).toEqual(['c1', 'c2'])
    expect(accusedIds(undefined, { kind: 'exhausted', characterId: 'c4', fresh: true })).toEqual(['c4'])
  })
  it('never rules out the culprit of a solved case', () => {
    expect(accusedIds(['c1'], { kind: 'solved', characterId: 'c3', fresh: true })).toEqual(['c1'])
  })
})

describe('attemptsLeftOf', () => {
  it('prefers the state, falls back to what the accusations say and stays within 0 to 3', () => {
    expect(attemptsLeftOf(2, [])).toBe(2)
    expect(attemptsLeftOf(undefined, ['a'])).toBe(2)
    expect(attemptsLeftOf(undefined, [])).toBe(3)
    expect(attemptsLeftOf(9, [])).toBe(3)
    expect(attemptsLeftOf(undefined, ['a', 'b', 'c', 'd'])).toBe(0)
  })
})

describe('fitColumnsFor', () => {
  it('keeps up to five suspects on one row, then splits them over two', () => {
    expect([0, 1, 4, 5, 6, 9, 10, 12].map(fitColumnsFor)).toEqual([1, 1, 4, 5, 3, 5, 5, 6])
  })
})

describe('columnsFor', () => {
  it('keeps few portraits large and fits many in two rows', () => {
    expect([0, 1, 4, 5, 6, 7, 8, 9, 14].map(columnsFor)).toEqual([1, 1, 4, 3, 3, 4, 4, 5, 5])
  })
})

describe('characterById', () => {
  it('finds a character or nothing', () => {
    const list = [{ id: 'a', name: 'Ana', imageUrl: 'a' }]
    expect(characterById(list, 'a')?.name).toBe('Ana')
    expect(characterById(list, 'z')).toBeUndefined()
    expect(characterById(list, undefined)).toBeUndefined()
  })
})
