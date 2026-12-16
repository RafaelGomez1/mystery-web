import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanUp, cues, stickPostIt, throwPostIt, type Fx } from './noteMotion'
import { FIXED_MS, type Phase } from './noteStage'
import { PAPER_MS } from './paper'
import { fakeContext } from './paperCanvas.test'

const phase = (over: Partial<Phase>): Phase => ({ kind: 'add', ms: 3000, typeMs: 800, eraseMs: 0, ...over })

function noteDom() {
  const note = document.createElement('li')
  note.className = 'dk-note'
  note.innerHTML =
    '<span class="dk-note__shadow"></span><div class="dk-note__paper"><div class="dk-note__text"><span class="dk-ink"><span class="dk-w"><span class="dk-ch">H</span><span class="dk-ch">i</span></span></span></div><span class="dk-note__smooth"></span></div>'
  document.body.append(note)
  return note
}

function fxDom(): Fx {
  const div = () => document.body.appendChild(document.createElement('div'))
  return { layer: div(), canvas: document.body.appendChild(document.createElement('canvas')), bin: div(), marker: div(), pencil: div(), eraser: div() }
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
    const thrown = cues(phase({ kind: 'remove', ms: PAPER_MS, typeMs: 0 }), false)
    expect(thrown.map((c) => c.cue)).toEqual(['paper', 'crumple', 'toss'])
    expect(thrown.map((c) => c.at)).toEqual([0, expect.closeTo(680), expect.closeTo(1400)])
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
  const ctx = fakeContext()
  const getContext = HTMLCanvasElement.prototype.getContext
  beforeEach(() => {
    vi.useFakeTimers()
    animate = vi.fn(() => ({ cancel: vi.fn(), finished: Promise.resolve() }))
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate
    Element.prototype.getAnimations = (() => [{ cancel: vi.fn() }]) as unknown as typeof Element.prototype.getAnimations
    HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as typeof getContext
  })
  afterEach(() => {
    vi.useRealTimers()
    // @ts-expect-error jsdom has none: put it back the way it was
    delete Element.prototype.animate
    // @ts-expect-error see above
    delete Element.prototype.getAnimations
    HTMLCanvasElement.prototype.getContext = getContext
    document.body.replaceChildren()
  })

  it('sticks a post-it: a pad comes and goes, the sheet curls as it is peeled and settles', async () => {
    const note = noteDom()
    const fx = fxDom()
    const done = stickPostIt(note, phase({ ms: FIXED_MS.postit.add + 800 }), fx, new AbortController().signal)
    expect(fx.layer?.querySelector('.dk-pad')).not.toBeNull()
    await vi.advanceTimersByTimeAsync(FIXED_MS.postit.add + 900)
    await done
    expect(fx.layer?.querySelector('.dk-pad')).toBeNull()
    const curls = animate.mock.calls.filter(([frames]) => (frames as Keyframe[]).some((f) => '--curl' in f))
    expect(curls.length).toBeGreaterThanOrEqual(4)
    expect(fx.marker?.style.opacity).toBe('0')
  })

  it('throws a post-it: drawn on the canvas into the basket, the note itself hidden', async () => {
    const note = noteDom()
    const fx = fxDom()
    const job = throwPostIt(note, phase({ kind: 'remove', ms: PAPER_MS, typeMs: 0 }), fx, 7, new AbortController().signal)
    expect(note.style.visibility).toBe('hidden')
    await vi.advanceTimersByTimeAsync(PAPER_MS + 50)
    await job
    expect(ctx.calls.drawImage).toBeGreaterThan(0)
    expect(fx.bin?.classList.contains('is-over')).toBe(false)
    cleanUp(note, fx)
    expect(note.style.visibility).toBe('')
  })

  it('just fades the note when there is nothing to draw on', async () => {
    const note = noteDom()
    const job = throwPostIt(note, phase({ kind: 'remove', ms: 1000, typeMs: 0 }), { ...fxDom(), canvas: null }, 1, new AbortController().signal)
    await vi.advanceTimersByTimeAsync(1000)
    await job
    expect(note.style.visibility).toBe('')
    expect(animate).toHaveBeenCalledWith([{ opacity: 1 }, { opacity: 0 }], expect.objectContaining({ duration: 800 }))
  })

  it('stops at once when the job is cut short', async () => {
    const note = noteDom()
    const fx = fxDom()
    const ctrl = new AbortController()
    const job = stickPostIt(note, phase({ ms: FIXED_MS.postit.add + 800 }), fx, ctrl.signal)
    ctrl.abort()
    cleanUp(note, fx, document.createElement('div'))
    await job
    expect(fx.layer?.childElementCount).toBe(0)
  })
})
