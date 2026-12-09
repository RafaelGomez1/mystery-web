import { describe, expect, it } from 'vitest'
import { assignSlots, clearOffset, FAN, hash, layoutDesk, MAX_POLAROID_REM, MIN_POLAROID_REM, slotOffset, unit, type Island } from './deskLayout'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `character-${i + 1}`)
const islands = (n: number, notes = 2): Island[] => ids(n).map((id) => ({ id, noteIds: Array.from({ length: notes }, (_, k) => `${id}-n${k}`) }))
const slotsFor = (list: Island[]) => assignSlots(new Map(), list)

describe('hash and unit', () => {
  it('are stable and in range', () => {
    expect(hash('a')).toBe(hash('a'))
    expect(hash('a')).not.toBe(hash('b'))
    for (const salt of ['x', 'y', 1, 2]) {
      const u = unit('some-id', salt)
      expect(u).toBeGreaterThanOrEqual(-1)
      expect(u).toBeLessThan(1)
    }
    expect(unit('some-id', 'x')).toBe(unit('some-id', 'x'))
  })
})

describe('assignSlots', () => {
  it('numbers a new owner’s notes from zero', () => {
    const slots = slotsFor([{ id: 'c', noteIds: ['a', 'b', 'c'] }])
    expect([...slots.values()]).toEqual([0, 1, 2])
  })

  it('keeps every note on its slot while others come and go, and reuses a freed slot', () => {
    const first = slotsFor([{ id: 'c', noteIds: ['a', 'b', 'c'] }])
    const after = assignSlots(first, [{ id: 'c', noteIds: ['a', 'c', 'd'] }])
    expect(after.get('a')).toBe(0)
    expect(after.get('c')).toBe(2)
    expect(after.get('d')).toBe(1)
    expect(after.has('b')).toBe(false)
  })
})

describe('slots', () => {
  it('walk the fan, then form a loose pile one lap further out', () => {
    expect(slotOffset(0)).toEqual(FAN[0])
    const lap = slotOffset(FAN.length)
    expect(lap[0]).toBeGreaterThan(FAN[0][0])
    expect(lap[1]).toBeGreaterThan(FAN[0][1])
  })

  it('a squeezed fan never pulls a note onto the photo', () => {
    expect(clearOffset([1.1, -0.5], 0.5)[0]).toBeGreaterThanOrEqual(1)
    expect(clearOffset([-1.1, 0.4], 0.5)[0]).toBeLessThanOrEqual(-1)
    expect(clearOffset([0.1, 1.12], 0.5)[1]).toBeGreaterThanOrEqual(1)
    expect(clearOffset([0.2, -1.2], 0.5)[1]).toBeLessThanOrEqual(-1)
    // A diagonal slot is simply scaled.
    expect(clearOffset([1.0, 0.9], 0.5)).toEqual([0.5, 0.45])
  })
})

describe('layoutDesk', () => {
  it('picks the grid that gives the biggest polaroids, and keeps every pin on the felt', () => {
    // A wide, short board (the wall board beside the notebook): four suspects in two rows of two, not three columns.
    const list = islands(4)
    const { islands: placed } = layoutDesk(40, 24, list, slotsFor(list))
    expect(placed.filter((p) => p.y < 12)).toHaveLength(2)
    expect(placed.filter((p) => p.y >= 12)).toHaveLength(2)
    for (const p of placed) {
      expect(p.y - p.ph / 2).toBeGreaterThanOrEqual(0.69)
      expect(p.y + p.ph / 2).toBeLessThanOrEqual(24 - 0.69)
    }
  })

  it('has nothing to place without characters or room', () => {
    expect(layoutDesk(30, 26, [], new Map()).islands).toEqual([])
    expect(layoutDesk(0, 26, islands(2), new Map()).islands).toEqual([])
    expect(layoutDesk(30, 0, islands(2), new Map()).islands).toEqual([])
  })

  it.each([1, 2, 3, 4, 7, 9, 12, 16])('keeps %i islands on the board, and apart', (n) => {
    const list = islands(n)
    const { islands: placed } = layoutDesk(33, 28, list, slotsFor(list))
    expect(placed).toHaveLength(n)
    for (const p of placed) {
      expect(p.x - p.pw / 2).toBeGreaterThanOrEqual(-0.01)
      expect(p.x + p.pw / 2).toBeLessThanOrEqual(33.01)
      expect(p.y - p.ph / 2).toBeGreaterThanOrEqual(-0.01)
      expect(p.y + p.ph / 2).toBeLessThanOrEqual(28.01)
      expect(p.pw).toBeGreaterThanOrEqual(MIN_POLAROID_REM)
      expect(p.pw).toBeLessThanOrEqual(MAX_POLAROID_REM)
    }
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]
        const b = placed[j]
        const apartX = Math.abs(a.x - b.x) >= (a.pw + b.pw) / 2
        const apartY = Math.abs(a.y - b.y) >= (a.ph + b.ph) / 2
        expect(apartX || apartY).toBe(true)
      }
    }
  })

  it.each([
    [33, 28, 12, 10],
    [33, 28, 4, 10],
    [20, 24, 5, 8],
    [14, 30, 6, 6],
  ])('keeps every post-it inside a %f x %f board with %i characters of %i notes', (w, h, n, notes) => {
    const list = islands(n, notes)
    const { islands: placed } = layoutDesk(w, h, list, slotsFor(list))
    for (const island of placed) {
      for (const note of island.notes) {
        expect(note.x - island.nw / 2).toBeGreaterThanOrEqual(-0.01)
        expect(note.x + island.nw / 2).toBeLessThanOrEqual(w + 0.01)
        expect(note.y - (island.nw * 0.8) / 2).toBeGreaterThanOrEqual(-0.01)
        expect(note.y + (island.nw * 0.8) / 2).toBeLessThanOrEqual(h + 0.01)
      }
    }
  })

  it('centres a post-it on a board narrower than the post-it', () => {
    const { islands: placed } = layoutDesk(4, 30, [{ id: 'c', noteIds: ['n1'] }], new Map([['n1', 0]]))
    expect(placed[0].notes[0].x).toBe(2)
  })

  it('is the same every time and does not depend on list order', () => {
    const list = islands(6)
    const a = layoutDesk(33, 28, list, slotsFor(list))
    const b = layoutDesk(33, 28, [...list].reverse(), slotsFor(list))
    const at = (layout: typeof a, id: string) => layout.islands.find((i) => i.id === id)
    for (const { id } of list) expect(at(a, id)).toEqual(at(b, id))
  })

  it('does not look like a grid: positions are off-centre and tilts differ', () => {
    const list = islands(6)
    const { islands: placed } = layoutDesk(33, 28, list, slotsFor(list))
    expect(new Set(placed.map((p) => p.tilt.toFixed(2))).size).toBeGreaterThan(3)
    expect(new Set(placed.map((p) => p.y.toFixed(1))).size).toBeGreaterThan(3)
  })

  it('never moves a note when another one is added', () => {
    const before = islands(4, 2)
    const slots = slotsFor(before)
    const one = layoutDesk(33, 28, before, slots)
    const grown = before.map((i, k) => (k === 0 ? { ...i, noteIds: [...i.noteIds, 'extra'] } : i))
    const two = layoutDesk(33, 28, grown, assignSlots(slots, grown))
    for (const island of one.islands) {
      const other = two.islands.find((i) => i.id === island.id)
      expect(other?.x).toBe(island.x)
      for (const note of island.notes) expect(other?.notes.find((n) => n.id === note.id)).toEqual(note)
    }
  })

  it('lays out an island with notes that came without a slot', () => {
    const { islands: placed } = layoutDesk(33, 28, [{ id: 'c', noteIds: ['n1', 'n2'] }], new Map())
    expect(placed[0].notes).toHaveLength(2)
  })

  it('spreads a short last row across the board', () => {
    const list = islands(5)
    const { islands: placed } = layoutDesk(33, 28, list, slotsFor(list))
    const bottom = [...placed].sort((a, b) => b.y - a.y).slice(0, 2)
    expect(Math.abs(bottom[0].x - bottom[1].x)).toBeGreaterThan(8)
  })
})
