import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cues, eraseLine, loadBall, rewriteLine, rewritePostIt, stickPostIt, throwPostIt, writeLine, type Fx } from './noteMotion'
import { FIXED_MS, type Phase } from './noteStage'

const phase = (over: Partial<Phase>): Phase => ({ kind: 'add', ms: 3000, typeMs: 800, eraseMs: 0, ...over })

function noteDom() {
  const note = document.createElement('li')
  note.className = 'dk-note'
  note.innerHTML =
    '<span class="dk-note__shadow"></span><div class="dk-note__paper"><div class="dk-note__text"><span class="dk-ink"><span class="dk-w">Hola</span></span></div></div>'
  document.body.append(note)
  return note
}

function fxDom(): Fx {
  const div = () => document.body.appendChild(document.createElement('div'))
  return { layer: div(), air: div(), bin: div(), marker: div(), pencil: div(), eraser: div() }
}

describe('cues', () => {
  it('times the post-it sounds to its choreography', () => {
    const add = phase({ ms: FIXED_MS.postit.add + 800 })
    expect(cues(add, false)).toEqual([
      { at: 660, cue: 'marker', seconds: 0.8 },
      { at: 660 + 320 + 600 + 800, cue: 'paper' },
    ])
    const edit = cues(phase({ kind: 'edit', ms: FIXED_MS.postit.edit + 600 + 800, eraseMs: 600 }), false)
    expect(edit.map((c) => c.cue)).toEqual(['marker', 'marker'])
    expect(edit[0].seconds).toBe(0.6)
    const thrown = cues(phase({ kind: 'remove', ms: FIXED_MS.postit.remove, typeMs: 0 }), false)
    expect(thrown.map((c) => c.cue)).toEqual(['paper', 'crumple', 'toss'])
    expect(thrown.map((c) => c.at)).toEqual([0, expect.closeTo(560), expect.closeTo(1400)])
  })

  it('times the notebook sounds: pencil, eraser, and both for an edit; a backlog halves the fixed part', () => {
    expect(cues(phase({ ms: FIXED_MS.book.add + 800 }), true)).toEqual([{ at: 350, cue: 'pencil', seconds: 0.8 }])
    expect(cues(phase({ kind: 'remove', ms: FIXED_MS.book.remove + 900, typeMs: 0, eraseMs: 900 }), true)).toEqual([{ at: 350, cue: 'rub', seconds: 0.9 }])
    const edit = cues(phase({ kind: 'edit', ms: (FIXED_MS.book.edit + 900 + 800) / 2, typeMs: 400, eraseMs: 450 }), true)
    expect(edit.map((c) => c.cue)).toEqual(['rub', 'pencil'])
    expect(edit[0].at).toBe(175)
  })
})

describe('choreography', () => {
  let animate: ReturnType<typeof vi.fn>
  beforeEach(() => {
    vi.useFakeTimers()
    animate = vi.fn()
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate
    Element.prototype.getAnimations = (() => [{ cancel: vi.fn() }]) as unknown as typeof Element.prototype.getAnimations
  })
  afterEach(() => {
    vi.useRealTimers()
    // @ts-expect-error jsdom has none: put it back the way it was
    delete Element.prototype.animate
    // @ts-expect-error see above
    delete Element.prototype.getAnimations
    document.body.replaceChildren()
  })

  const framesOf = (el: Element | null) => animate.mock.calls.filter((_, i) => animate.mock.contexts[i] === el).flatMap(([frames]) => frames as Keyframe[])
  const swap = (root: HTMLElement) => () => {
    root.querySelector('.dk-ink')!.outerHTML = '<span class="dk-ink dk-ink--unwritten"><span class="dk-w">Adiós</span></span>'
  }
  const para = (next = false) => {
    const list = document.body.appendChild(document.createElement('ul'))
    list.innerHTML = `<li><span class="dk-para__text"><span class="dk-ink"><span class="dk-w">Hola</span></span></span></li>${next ? '<li>Otra</li>' : ''}`
    return list.firstElementChild as HTMLElement
  }

  it('sticks a post-it: a pad comes and goes, the marker writes, the sheet leans as it is peeled', async () => {
    const note = noteDom()
    const fx = fxDom()
    const job = new AbortController()
    const done = stickPostIt(note, phase({ ms: FIXED_MS.postit.add + 800 }), fx, job.signal)
    expect(fx.layer?.querySelector('.dk-pad')).not.toBeNull()
    await vi.advanceTimersByTimeAsync(FIXED_MS.postit.add + 900)
    await done
    expect(framesOf(fx.marker).length).toBeGreaterThan(5)
    expect(framesOf(note.querySelector('.dk-note__paper')).some((f) => String(f.scale).startsWith('1 0.8'))).toBe(true)
    job.abort()
    expect(fx.layer?.childElementCount).toBe(0)
    expect(note.querySelector('.dk-lines')).toBeNull()
  })

  it('never moves anything by a share of its own size: a TV would draw every frame itself', async () => {
    const note = noteDom()
    const fx = fxDom()
    const signal = new AbortController().signal
    void stickPostIt(note, phase({ ms: FIXED_MS.postit.add + 800 }), fx, signal)
    void throwPostIt(note, phase({ kind: 'remove', ms: FIXED_MS.postit.remove, typeMs: 0 }), fx, signal)
    await vi.advanceTimersByTimeAsync(4000)
    const moves = animate.mock.calls.flatMap(([frames]) => (frames as Keyframe[]).map((f) => String(f.translate ?? '')))
    expect(moves.filter((m) => m.includes('%'))).toEqual([])
  })

  it('rewrites a post-it: struck through, then the new words, without the strike', async () => {
    const note = noteDom()
    const fx = fxDom()
    const done = rewritePostIt(note, phase({ kind: 'edit', ms: FIXED_MS.postit.edit + 1400, eraseMs: 600 }), fx, swap(note), new AbortController().signal)
    const strike = note.querySelector('.dk-line__strike')
    await vi.advanceTimersByTimeAsync(700)
    expect(framesOf(strike)).toEqual([{ scale: '0 1' }, { scale: '1 1' }])
    await vi.advanceTimersByTimeAsync(2000)
    await done
    expect(strike?.isConnected).toBe(false)
    expect(note.querySelector('.dk-line__words')).toHaveTextContent('Adiós')
  })

  it('throws a post-it: the ball takes over from the note, flies to the basket and is gone', async () => {
    loadBall()
    const note = noteDom()
    const fx = fxDom()
    const job = new AbortController()
    const ms = FIXED_MS.postit.remove
    const done = throwPostIt(note, phase({ kind: 'remove', ms, typeMs: 0 }), fx, job.signal)
    const strip = fx.air?.querySelector('.dk-ball__strip') ?? null
    expect(new Set(framesOf(strip).map((f) => f.translate)).size).toBeGreaterThan(0)
    expect(framesOf(strip)).toHaveLength(7)
    expect(framesOf(note).at(-1)).toEqual({ opacity: 0 })
    expect(framesOf(fx.bin).length).toBeGreaterThan(0)
    await vi.advanceTimersByTimeAsync(ms)
    await done
    job.abort()
    expect(fx.air?.childElementCount).toBe(0)
  })

  it('just fades the note when there is nowhere to throw it', async () => {
    const note = noteDom()
    const job = throwPostIt(note, phase({ kind: 'remove', ms: 1000, typeMs: 0 }), { ...fxDom(), air: null }, new AbortController().signal)
    await vi.advanceTimersByTimeAsync(1000)
    await job
    expect(animate).toHaveBeenCalledWith([{ opacity: 1 }, { opacity: 0 }], expect.objectContaining({ duration: 800 }))
  })

  it('writes a notebook line, and rubs one out before writing it again', async () => {
    const fx = fxDom()
    const signal = new AbortController().signal
    const added = writeLine(para(), phase({ ms: FIXED_MS.book.add + 800 }), fx, signal)
    await vi.advanceTimersByTimeAsync(FIXED_MS.book.add + 800)
    await added
    expect(framesOf(fx.pencil).length).toBeGreaterThan(5)
    const line = para()
    const edited = rewriteLine(line, phase({ kind: 'edit', ms: FIXED_MS.book.edit + 1700, eraseMs: 900 }), fx, swap(line), signal)
    expect(line.querySelector('.dk-line__ghost')).toHaveTextContent('Hola')
    await vi.advanceTimersByTimeAsync(FIXED_MS.book.edit + 1800)
    await edited
    expect(framesOf(fx.eraser).length).toBeGreaterThan(5)
    expect(line.querySelector('.dk-line__words')).toHaveTextContent('Adiós')
  })

  it('rubs out a notebook line, then the ones below slide up', async () => {
    const fx = fxDom()
    const line = para(true)
    const done = eraseLine(line, phase({ kind: 'remove', ms: FIXED_MS.book.remove + 900, typeMs: 0, eraseMs: 900 }), fx, new AbortController().signal)
    await vi.advanceTimersByTimeAsync(1600)
    expect(animate.mock.contexts).not.toContain(line.nextElementSibling)
    await vi.advanceTimersByTimeAsync(700)
    await done
    expect(animate.mock.contexts).toContain(line.nextElementSibling)
    expect(framesOf(line).at(-1)).toEqual({ opacity: 0 })
  })

  it('stops at once when the job is cut short', async () => {
    const fx = fxDom()
    const ctrl = new AbortController()
    const write = vi.fn()
    const edit = phase({ kind: 'edit', ms: 3000, eraseMs: 600 })
    const jobs = [
      stickPostIt(noteDom(), phase({ ms: 3000 }), fx, ctrl.signal),
      rewritePostIt(noteDom(), edit, fx, write, ctrl.signal),
      rewriteLine(para(), edit, fx, write, ctrl.signal),
      eraseLine(para(true), phase({ kind: 'remove', ms: 2200, eraseMs: 900 }), fx, ctrl.signal),
    ]
    ctrl.abort()
    await Promise.all(jobs)
    expect(write).not.toHaveBeenCalled()
    expect(fx.layer?.childElementCount).toBe(0)
    expect(document.querySelector('.dk-lines')).toBeNull()
  })

  it('keeps its time with no words to write', async () => {
    const note = noteDom()
    note.querySelector('.dk-ink')!.replaceChildren()
    const fx = fxDom()
    const signal = new AbortController().signal
    const jobs = [rewritePostIt(note, phase({ kind: 'edit', ms: 2300, eraseMs: 600 }), fx, vi.fn(), signal), stickPostIt(note, phase({ ms: 3000 }), fx, signal)]
    await vi.advanceTimersByTimeAsync(4000)
    await Promise.all(jobs)
    expect(framesOf(fx.marker)).toEqual([])
  })
})
