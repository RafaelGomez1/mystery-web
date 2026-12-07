import type { BoardNote } from '../api/client'

/** How much of a page one note takes: its wrapped lines plus a half-line gap. */
export function noteLines(text: string, charsPerLine: number): number {
  return Math.max(1, Math.ceil(text.length / Math.max(1, charsPerLine))) + 0.5
}

/**
 * Notes in order, one paragraph each, filling pages top to bottom. A note taller than a page still gets a page
 * of its own (it is clipped there, and the accessible text has it all).
 */
export function paginate(notes: BoardNote[], charsPerLine: number, linesPerPage: number): BoardNote[][] {
  const pages: BoardNote[][] = [[]]
  let used = 0
  for (const note of notes) {
    const cost = noteLines(note.text, charsPerLine)
    const page = pages[pages.length - 1]
    if (page.length > 0 && used + cost > linesPerPage) {
      pages.push([note])
      used = cost
    } else {
      page.push(note)
      used += cost
    }
  }
  return pages
}

export function pageOfNote(pages: BoardNote[][], id: string): number {
  const index = pages.findIndex((page) => page.some((n) => n.id === id))
  return index < 0 ? 0 : index
}
