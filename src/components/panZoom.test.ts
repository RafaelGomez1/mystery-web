import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPanZoom, settle, zoomAt, zoomLimits, type PanZoom, type ZoomLevel } from './panZoom'

const STAGE = { w: 400, h: 600 }
const RECEIPT = { w: 200, h: 600 }

describe('geometry', () => {
  it('fits the whole document and lets a tall one grow to three screen widths', () => {
    expect(zoomLimits(STAGE, { w: 800, h: 600 })).toEqual({ fit: 0.5, max: 2 })
    expect(zoomLimits(STAGE, RECEIPT)).toEqual({ fit: 1, max: 6 })
  })

  it('centres a small document and stops a large one at its edges', () => {
    expect(settle({ x: -50, y: 9, s: 1 }, STAGE, RECEIPT)).toEqual({ x: 100, y: 0, s: 1 })
    expect(settle({ x: 50, y: -9999, s: 4 }, STAGE, RECEIPT)).toEqual({ x: 0, y: -1800, s: 4 })
  })

  it('keeps the point under the fingers while zooming, within the limits', () => {
    const limits = zoomLimits(STAGE, RECEIPT)
    const before = { x: -100, y: -300, s: 3 }
    const after = zoomAt(before, 4, 200, 300, limits, STAGE, RECEIPT)
    expect((200 - after.x) / after.s).toBeCloseTo((200 - before.x) / before.s)
    expect((300 - after.y) / after.s).toBeCloseTo((300 - before.y) / before.s)
    expect(zoomAt(before, 99, 200, 300, limits, STAGE, RECEIPT).s).toBe(6)
    expect(zoomAt(before, 0.1, 200, 300, limits, STAGE, RECEIPT).s).toBe(1)
  })
})

describe('gestures', () => {
  let stage: HTMLDivElement
  let img: HTMLImageElement
  let engine: PanZoom
  let level: ZoomLevel | undefined
  let resize: () => void
  let room = STAGE
  let reduced = true

  const at = () => {
    // jsdom may shorten a zero.
    const [x = 0, y = 0] = (img.style.transform.match(/-?[\d.]+/g) ?? []).map(Number)
    return { x, y, w: parseFloat(img.style.width) }
  }
  let clock = 1000
  const point = (type: string, id: number, x: number, y: number, init: PointerEventInit = {}) => {
    const e = new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, ...init })
    clock += 16
    Object.defineProperty(e, 'timeStamp', { value: clock })
    stage.dispatchEvent(e)
  }
  const tap = (x: number, y: number) => {
    point('pointerdown', 1, x, y)
    point('pointerup', 1, x, y)
  }
  const key = (k: string, init: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key: k, cancelable: true, ...init })
    stage.dispatchEvent(e)
    return e.defaultPrevented
  }

  beforeEach(() => {
    room = STAGE
    reduced = true
    level = undefined
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          resize = cb
        }
        observe() {}
        disconnect() {}
      },
    )
    stage = document.createElement('div')
    Object.defineProperty(stage, 'clientWidth', { get: () => room.w })
    Object.defineProperty(stage, 'clientHeight', { get: () => room.h })
    img = document.createElement('img')
    engine = createPanZoom(stage, () => img, (l) => (level = l))
    engine.load(RECEIPT)
  })
  afterEach(() => {
    engine.destroy()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('opens on the whole document', () => {
    expect(level).toEqual({ percent: 100, atMin: true, atMax: false })
    expect(at()).toEqual({ x: 100, y: 0, w: 200 })
  })

  it('a pinch zooms around the fingers, and the finger left behind keeps dragging without a jump', () => {
    point('pointerdown', 1, 150, 300)
    point('pointerdown', 2, 250, 300)
    point('pointermove', 1, 50, 300)
    point('pointermove', 2, 350, 300)
    expect(level?.percent).toBe(300)
    expect((200 - at().x) / at().w).toBeCloseTo(0.5)
    point('pointerup', 2, 350, 300)
    const before = at()
    point('pointermove', 1, 60, 310)
    expect(at()).toEqual({ ...before, x: before.x + 10, y: before.y + 10 })
  })

  it('a pinch can never pass the limits', () => {
    point('pointerdown', 1, 199, 300)
    point('pointerdown', 2, 201, 300)
    point('pointerdown', 3, 10, 10) // a third finger is ignored
    point('pointermove', 2, 400, 300)
    expect(level).toEqual({ percent: 600, atMin: false, atMax: true })
    point('pointermove', 2, 200, 300)
    expect(level?.percent).toBe(100)
  })

  it('an interrupted gesture lets go of the document', () => {
    engine.zoomIn()
    engine.zoomIn()
    engine.zoomIn()
    point('pointerdown', 1, 200, 300)
    expect(stage).toHaveClass('is-held')
    point('pointercancel', 1, 200, 300)
    expect(stage).not.toHaveClass('is-held')
    const before = at()
    point('pointermove', 1, 100, 100)
    expect(at()).toEqual(before)
  })

  it('a double tap zooms where it lands and the next one shows the whole document', () => {
    tap(200, 300)
    tap(200, 300)
    expect(level?.percent).toBe(250)
    tap(50, 50)
    tap(300, 500) // far from the first: two single taps
    expect(level?.percent).toBe(250)
    clock += 1000
    tap(200, 300)
    tap(200, 300)
    expect(level?.atMin).toBe(true)
  })

  it('ignores the right mouse button', () => {
    point('pointerdown', 1, 200, 300, { button: 2 })
    expect(stage).not.toHaveClass('is-held')
  })

  it('buttons keep the centre of the view', () => {
    engine.zoomIn()
    engine.zoomIn()
    engine.zoomIn()
    expect(level?.percent).toBe(338)
    expect((200 - at().x) / at().w).toBeCloseTo(0.5)
    engine.zoomOut()
    expect(level?.percent).toBe(225)
    engine.showAll()
    expect(level?.percent).toBe(100)
  })

  it('the trackpad pinches with ctrl and pans without it', () => {
    stage.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, ctrlKey: true, clientX: 200, clientY: 300 }))
    expect(level!.percent).toBeGreaterThan(400)
    const before = at()
    const e = new WheelEvent('wheel', { deltaX: 10, deltaY: 1, deltaMode: 1, cancelable: true })
    stage.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
    expect(at().x).toBeCloseTo(before.x - 160)
    expect(at().y).toBeCloseTo(before.y - 16)
  })

  it('keys zoom and pan, and leave every other key and browser shortcut alone', () => {
    for (let i = 0; i < 3; i++) expect(key('+')).toBe(true)
    const before = at()
    key('ArrowRight')
    key('ArrowDown')
    expect(at()).toEqual({ ...before, x: before.x - 80, y: before.y - 80 })
    key('-')
    expect(level?.percent).toBe(225)
    key('0')
    expect(level?.percent).toBe(100)
    expect(key('a')).toBe(false)
    expect(key('+', { metaKey: true })).toBe(false)
    expect(level?.percent).toBe(100)
  })

  it('turning the phone keeps the zoom and the middle of the view', () => {
    engine.zoomIn()
    engine.zoomIn()
    engine.zoomIn()
    room = { w: 600, h: 400 }
    resize()
    expect(level?.percent).toBe(338)
    expect((300 - at().x) / at().w).toBeCloseTo(0.5)
    engine.showAll()
    room = STAGE
    resize()
    expect(level?.atMin).toBe(true)
  })

  it('the same document again keeps the place, another one starts whole', () => {
    engine.zoomIn()
    engine.load(RECEIPT)
    expect(level?.percent).toBe(150)
    engine.load({ w: 800, h: 600 })
    expect(level?.percent).toBe(100)
  })

  it('an image with no size of its own fills the stage', () => {
    engine.load({ w: 0, h: 0 })
    expect(at()).toEqual({ x: 0, y: 0, w: 400 })
  })

  it('with motion allowed, quick presses add up and a flick glides on', () => {
    reduced = false
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    engine.zoomIn()
    engine.zoomIn()
    engine.zoomIn()
    vi.advanceTimersByTime(400)
    expect(level?.percent).toBe(338)
    point('pointerdown', 1, 200, 300)
    point('pointermove', 1, 180, 280)
    point('pointermove', 1, 160, 260)
    const released = at()
    point('pointerup', 1, 160, 260)
    vi.advanceTimersByTime(2000)
    expect(at().x).toBeLessThan(released.x)
    expect(at().y).toBeLessThan(released.y)
  })

  it('stops listening once destroyed', () => {
    engine.destroy()
    key('+')
    expect(level?.percent).toBe(100)
  })
})
