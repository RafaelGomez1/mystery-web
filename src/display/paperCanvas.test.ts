import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPaper, PAPER_MS } from './paper'
import { paintSheet, PaperCanvas } from './paperCanvas'

/** A 2D context that only counts what is drawn. */
export function fakeContext() {
  const calls: Record<string, number> = {}
  const count = (name: string) => () => void (calls[name] = (calls[name] ?? 0) + 1)
  const ctx = {
    calls,
    filter: 'none',
    fillStyle: '',
    font: '',
    textBaseline: 'alphabetic',
    createLinearGradient: () => ({ addColorStop: count('stop') }),
    measureText: () => ({ fontBoundingBoxAscent: 0, fontBoundingBoxDescent: 0 }),
    fillText: count('fillText'),
    fillRect: count('fillRect'),
    clearRect: count('clearRect'),
    drawImage: count('drawImage'),
    fill: count('fill'),
    clip: count('clip'),
    save: count('save'),
    restore: count('restore'),
    beginPath: count('beginPath'),
    closePath: count('closePath'),
    moveTo: count('moveTo'),
    lineTo: count('lineTo'),
    scale: count('scale'),
    setTransform: count('setTransform'),
  }
  return ctx
}

let ctx: ReturnType<typeof fakeContext>
const original = HTMLCanvasElement.prototype.getContext
beforeEach(() => {
  ctx = fakeContext()
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as typeof original
})
afterEach(() => {
  HTMLCanvasElement.prototype.getContext = original
})

function sheet(words: string[]) {
  const paper = document.createElement('div')
  const text = document.createElement('div')
  text.innerHTML = words.map((w) => `<span class="dk-w">${w}</span>`).join(' ')
  paper.append(text)
  document.body.append(paper)
  return { paper, text }
}

describe('paintSheet', () => {
  it('paints the paper and every word of the note', () => {
    const { paper, text } = sheet(['Tenía', 'una', 'llave.'])
    expect(paintSheet(paper, text, 2, true)).toBeInstanceOf(HTMLCanvasElement)
    expect(ctx.calls.fillText).toBe(3)
    expect(ctx.calls.fillRect).toBeGreaterThan(100)
  })

  it('paints plain text when the words are not split, and only paper for the back', () => {
    const { paper, text } = sheet([])
    text.textContent = 'Hola'
    paintSheet(paper, text, 1, true)
    expect(ctx.calls.fillText).toBe(1)
    paintSheet(paper, null, 1, false)
    expect(ctx.calls.fillText).toBe(1)
  })

  it('gives up without a 2D context', () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof original
    const { paper } = sheet([])
    expect(paintSheet(paper, null, 1, false)).toBeNull()
    expect(PaperCanvas.create(document.createElement('canvas'), paper as unknown as HTMLCanvasElement, paper as unknown as HTMLCanvasElement, [])).toBeNull()
  })
})

describe('PaperCanvas', () => {
  const paper = createPaper({ w: 100, h: 80, cx: 300, cy: 200, tilt: 0.1, binX: 900, binY: 600, boardH: 700 })
  const face = document.createElement('canvas')

  it('draws every triangle of the mesh with the note on it, and a shadow while near the felt', () => {
    const ren = PaperCanvas.create(document.createElement('canvas'), face, face, paper.uv)!
    ren.draw(paper.at(0), 0)
    const triangles = 16 * 16 * 2
    expect(ctx.calls.drawImage).toBe(triangles)
    expect(ctx.calls.clip).toBe(triangles)
    // One fill per triangle for its light, one for the shadow.
    expect(ctx.calls.fill).toBe(triangles + 1)
  })

  it('throws no shadow once in the basket, and clears', () => {
    const ren = PaperCanvas.create(document.createElement('canvas'), face, face, paper.uv)!
    ren.draw(paper.at(PAPER_MS), 0.5)
    expect(ctx.calls.fill).toBe(16 * 16 * 2)
    const cleared = ctx.calls.clearRect
    ren.clear()
    expect(ctx.calls.clearRect).toBe(cleared + 1)
  })

  it('draws the crumpled ball from both sides of the paper', () => {
    const back = document.createElement('canvas')
    const drawn = new Set<unknown>()
    ctx.drawImage = ((img: unknown) => void drawn.add(img)) as typeof ctx.drawImage
    const ren = PaperCanvas.create(document.createElement('canvas'), face, back, paper.uv)!
    ren.draw(paper.at(1300), 0)
    expect(drawn).toEqual(new Set([face, back]))
    vi.restoreAllMocks()
  })
})
