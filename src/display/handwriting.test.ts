import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearLines, linesOf, newInk, scrub, toolIn, wipe, write } from './handwriting'

type Box = { x: number; y: number; w: number; h: number }
let animate: ReturnType<typeof vi.fn>
const cancel = vi.fn()
const proto = HTMLElement.prototype
const sizes = new Map<Element, Box>()
const stubbed = ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight', 'clientHeight'] as const
const originals = stubbed.map((key) => [key, Object.getOwnPropertyDescriptor(key === 'clientHeight' ? Element.prototype : proto, key)!] as const)

/** A note whose words sit where they are told: two on the first line, one on the second, one clamped away. */
function note() {
  const host = document.createElement('div')
  const ink = document.createElement('span')
  const places: [string, Box][] = [
    ['Tenía', { x: 0, y: 0, w: 40, h: 20 }],
    ['una', { x: 50, y: 0, w: 30, h: 20 }],
    ['llave', { x: 0, y: 20, w: 40, h: 20 }],
    ['rota', { x: 0, y: 60, w: 40, h: 20 }],
  ]
  for (const [word, box] of places) {
    const el = document.createElement('span')
    el.className = 'dk-w'
    el.textContent = word
    sizes.set(el, box)
    ink.append(el)
  }
  sizes.set(host, { x: 0, y: 0, w: 100, h: 50 })
  host.append(ink)
  document.body.append(host)
  return { host, ink }
}

const moves = (el: Element) => animate.mock.calls.filter((_, i) => animate.mock.contexts[i] === el)

beforeEach(() => {
  vi.useFakeTimers()
  animate = vi.fn()
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate
  Element.prototype.getAnimations = (() => [{ cancel }]) as unknown as typeof Element.prototype.getAnimations
  const read = { offsetLeft: 'x', offsetTop: 'y', offsetWidth: 'w', offsetHeight: 'h', clientHeight: 'h' } as const
  for (const key of stubbed) Object.defineProperty(proto, key, { configurable: true, get: function (this: Element) { return sizes.get(this)?.[read[key]] ?? 0 } })
})
afterEach(() => {
  vi.useRealTimers()
  cancel.mockClear()
  sizes.clear()
  for (const [key, was] of originals) {
    if (key === 'clientHeight') delete (proto as unknown as Record<string, unknown>)[key]
    else Object.defineProperty(proto, key, was)
  }
  // @ts-expect-error jsdom has none: put it back the way it was
  delete Element.prototype.animate
  // @ts-expect-error see above
  delete Element.prototype.getAnimations
  document.body.replaceChildren()
})

describe('linesOf', () => {
  it('copies the words as whole lines, without the clamped ones, and puts everything back when the job ends', () => {
    const { host, ink } = note()
    const job = new AbortController()
    const lines = linesOf(ink, 'hidden', job.signal)
    expect(lines.map((l) => l.text.textContent)).toEqual(['Tenía una', 'llave'])
    expect(ink.style.visibility).toBe('hidden')
    // Shut: the window is a line's width away, and its words as much the other way.
    expect(parseFloat(lines[0].win.style.translate)).toBeCloseTo(-lines[0].w)
    expect(parseFloat(lines[0].text.style.translate)).toBeCloseTo(lines[0].w)
    job.abort()
    expect(host.querySelector('.dk-lines')).toBeNull()
    expect(ink.style.visibility).toBe('')
  })

  it('leaves the words in sight to strike them through, and a trace of them to rub them out', () => {
    const { host, ink } = note()
    const signal = new AbortController().signal
    const struck = linesOf(ink, 'strike', signal)
    expect(ink.style.visibility).toBe('')
    expect(struck[0].text.textContent).toBe('')
    clearLines(struck)
    expect(host.querySelector('.dk-lines')).toBeNull()
    linesOf(ink, 'shown', signal)
    expect(host.querySelector('.dk-line__ghost')).toHaveTextContent('Tenía una')
  })

  it('has nothing to do without words, or once the job is over', () => {
    const job = new AbortController()
    expect(linesOf(null, 'hidden', job.signal)).toEqual([])
    job.abort()
    expect(linesOf(note().ink, 'hidden', job.signal)).toEqual([])
  })
})

describe('sweeping', () => {
  it('slides a window and its words in opposite ways, so the words never move on screen', () => {
    const { ink } = note()
    const signal = new AbortController().signal
    const [line] = linesOf(ink, 'shown', signal)
    wipe(line, { at: 0, ms: 100 }, false, true, signal)
    expect(moves(line.win)[0][0]).toEqual([{ translate: '0px 0px' }, { translate: `${-line.w}px 0px` }])
    expect(moves(line.text)[0][0]).toEqual([{ translate: '0px 0px' }, { translate: `${line.w}px 0px` }])
  })

  it('writes line after line in the time given, the pen in one movement', async () => {
    const { ink } = note()
    const signal = new AbortController().signal
    const pen = document.body.appendChild(document.createElement('div'))
    const lines = linesOf(ink, 'hidden', signal)
    const done = write(lines, pen, 1000, signal)
    const [first, second] = lines.map((l) => moves(l.win)[0][1] as { delay: number; duration: number })
    expect(first.delay).toBe(0)
    expect(second.delay).toBeGreaterThan(first.duration)
    expect(second.delay + second.duration).toBeCloseTo(1000)
    expect(moves(pen)).toHaveLength(1)
    const offsets = (moves(pen)[0][0] as Keyframe[]).map((f) => f.offset as number)
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b))
    await vi.advanceTimersByTimeAsync(1000)
    expect(await done).toEqual({ x: 0, y: 0 })
  })

  it('rubs out like a snake: every other line right to left', async () => {
    const { ink } = note()
    const signal = new AbortController().signal
    const ways: boolean[] = []
    const done = scrub(linesOf(ink, 'shown', signal), null, 500, (_line, _slot, back) => void ways.push(back), signal)
    await vi.advanceTimersByTimeAsync(500)
    await done
    expect(ways).toEqual([false, true])
  })

  it('gives a tool back when the job ends', () => {
    const job = new AbortController()
    const pen = document.body.appendChild(document.createElement('div'))
    void toolIn(pen, { x: 10, y: 10 }, 100, job.signal)
    expect(moves(pen)).toHaveLength(1)
    job.abort()
    expect(cancel).toHaveBeenCalled()
  })
})

describe('newInk', () => {
  it('waits for React to draw the new words, but not for ever', async () => {
    const root = document.createElement('div')
    const signal = new AbortController().signal
    const late = newInk(root, signal)
    await vi.advanceTimersByTimeAsync(60)
    root.innerHTML = '<span class="dk-ink dk-ink--unwritten"></span>'
    await vi.advanceTimersByTimeAsync(30)
    expect(await late).toBe(root.firstElementChild)
    const never = newInk(document.createElement('div'), signal)
    await vi.advanceTimersByTimeAsync(400)
    expect(await never).toBeNull()
  })
})
