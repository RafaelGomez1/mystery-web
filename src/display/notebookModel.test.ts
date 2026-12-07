import { describe, expect, it } from 'vitest'
import { noteLines, pageOfNote, paginate } from './notebookModel'

const n = (id: string, len: number) => ({ id, text: 'x'.repeat(len) })

describe('notebook pages', () => {
  it('counts wrapped lines plus a gap, at least one line', () => {
    expect(noteLines('', 10)).toBe(1.5)
    expect(noteLines('x'.repeat(25), 10)).toBe(3.5)
    expect(noteLines('x', 0)).toBe(1.5)
  })

  it('has one empty page for no notes', () => {
    expect(paginate([], 10, 10)).toEqual([[]])
  })

  it('fills a page and starts the next when the next note does not fit', () => {
    const pages = paginate([n("a", 20), n("b", 20), n("c", 20)], 10, 6)
    expect(pages.map((p) => p.map((x) => x.id))).toEqual([['a', 'b'], ['c']])
  })

  it('gives a note taller than a page its own page', () => {
    const pages = paginate([n('a', 5), n('big', 500), n('b', 5)], 10, 6)
    expect(pages.map((p) => p.map((x) => x.id))).toEqual([['a'], ['big'], ['b']])
  })

  it('finds the page of a note, or the first page', () => {
    const pages = paginate([n("a", 20), n("b", 20), n("c", 20)], 10, 6)
    expect(pageOfNote(pages, 'c')).toBe(1)
    expect(pageOfNote(pages, 'missing')).toBe(0)
  })
})
