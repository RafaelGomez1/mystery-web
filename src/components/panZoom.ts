/**
 * Zoom and pan of one document inside a fixed stage: pinch, drag with a short glide, double tap, trackpad and keys.
 * It writes the image's style directly, so a gesture never waits for React; React only hears about the zoom level.
 * The point under the fingers (the centre, for the buttons) stays where it is.
 */
export type Size = { w: number; h: number }
/** Scale and top-left corner of the document, in stage pixels. */
export type View = { x: number; y: number; s: number }
export type Limits = { fit: number; max: number }
export type ZoomLevel = { percent: number; atMin: boolean; atMax: boolean }

const STEP = 1.5
const DOUBLE_TAP_ZOOM = 2.5
const DOUBLE_TAP_MS = 320
const DOUBLE_TAP_PX = 32
const TAP_SLOP_PX = 10
const PAN_KEY_PX = 80
const MOVE_MS = 220
/** Two scales this close are the same one: rounding must not leave a button enabled at its limit. */
const EPSILON = 0.001

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/** Whole document at the least; at most 4x that, and always enough to read a very tall receipt. */
export function zoomLimits(stage: Size, doc: Size): Limits {
  const fit = Math.min(stage.w / doc.w, stage.h / doc.h)
  return { fit, max: Math.max(fit * 4, (stage.w / doc.w) * 3) }
}

/** Keeps the document in the stage: centred where it is smaller, edge to edge where it is larger. */
export function settle(view: View, stage: Size, doc: Size): View {
  const axis = (at: number, size: number, room: number) => (size <= room ? (room - size) / 2 : clamp(at, room - size, 0))
  return { s: view.s, x: axis(view.x, doc.w * view.s, stage.w), y: axis(view.y, doc.h * view.s, stage.h) }
}

/** Zooms to a scale keeping the stage point (px, py) over the same spot of the document. */
export function zoomAt(view: View, scale: number, px: number, py: number, limits: Limits, stage: Size, doc: Size): View {
  const s = clamp(scale, limits.fit, limits.max)
  const k = s / view.s
  return settle({ s, x: px - (px - view.x) * k, y: py - (py - view.y) * k }, stage, doc)
}

export type PanZoom = {
  /** Call when the image has loaded. Starts with the whole document; a reload of the same one keeps the place. */
  load: (doc: Size) => void
  zoomIn: () => void
  zoomOut: () => void
  showAll: () => void
  destroy: () => void
}

export function createPanZoom(stage: HTMLElement, img: () => HTMLElement | null, onZoom: (level: ZoomLevel) => void): PanZoom {
  let doc: Size | undefined
  let view: View = { x: 0, y: 0, s: 1 }
  let limits: Limits = { fit: 1, max: 4 }
  let level: ZoomLevel | undefined
  let frame = 0
  /** Where a running move ends, so quick presses add up. */
  let goal: View | undefined

  const size = (): Size => ({ w: stage.clientWidth, h: stage.clientHeight })
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const stop = () => {
    cancelAnimationFrame(frame)
    goal = undefined
  }

  const paint = (next: View) => {
    view = next
    const el = img()
    if (!doc || !el) return
    el.style.width = `${doc.w * view.s}px`
    el.style.height = `${doc.h * view.s}px`
    el.style.transform = `translate(${view.x}px, ${view.y}px)`
    const now: ZoomLevel = {
      percent: Math.round((view.s / limits.fit) * 100),
      atMin: view.s <= limits.fit * (1 + EPSILON),
      atMax: view.s >= limits.max * (1 - EPSILON),
    }
    stage.classList.toggle('can-pan', !now.atMin)
    if (level && level.percent === now.percent && level.atMin === now.atMin && level.atMax === now.atMax) return
    level = now
    onZoom(now)
  }

  const moveTo = (target: View) => {
    stop()
    if (calm()) return paint(target)
    goal = target
    const from = view
    const start = performance.now()
    const step = (now: number) => {
      const p = clamp((now - start) / MOVE_MS, 0, 1)
      const e = 1 - (1 - p) ** 4
      paint({ x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, s: from.s + (target.s - from.s) * e })
      if (p < 1) frame = requestAnimationFrame(step)
      else goal = undefined
    }
    frame = requestAnimationFrame(step)
  }

  const zoomTo = (from: View, scale: number, px: number, py: number) => (doc ? zoomAt(from, scale, px, py, limits, size(), doc) : from)
  const zoomBy = (factor: number) => {
    const from = goal ?? view
    moveTo(zoomTo(from, from.s * factor, stage.clientWidth / 2, stage.clientHeight / 2))
  }
  const showAll = () => moveTo(zoomTo(view, limits.fit, 0, 0))
  const panBy = (from: View, dx: number, dy: number) => (doc ? settle({ s: from.s, x: from.x + dx, y: from.y + dy }, size(), doc) : from)

  /** The stage changed size (rotation, window) or the image is new: keep the zoom level unless it must start over. */
  const measure = (restart: boolean) => {
    const room = size()
    if (!doc || !room.w || !room.h) return
    stop()
    const zoom = view.s / limits.fit
    const before = view
    const oldLimits = limits
    limits = zoomLimits(room, doc)
    if (restart) return paint(settle({ x: 0, y: 0, s: limits.fit }, room, doc))
    // Hold the middle of what was on screen.
    const cx = (lastRoom.w / 2 - before.x) / (doc.w * before.s)
    const cy = (lastRoom.h / 2 - before.y) / (doc.h * before.s)
    const s = before.s <= oldLimits.fit * (1 + EPSILON) ? limits.fit : clamp(limits.fit * zoom, limits.fit, limits.max)
    paint(settle({ s, x: room.w / 2 - cx * doc.w * s, y: room.h / 2 - cy * doc.h * s }, room, doc))
  }
  let lastRoom = size()
  const resized = new ResizeObserver(() => {
    measure(false)
    lastRoom = size()
  })
  resized.observe(stage)

  /* Fingers and mouse */
  type Point = { x: number; y: number }
  const down = new Map<number, Point>()
  let grip = { x: 0, y: 0, spread: 0 }
  /** A pinch is read from where it began: step by step, the centring of a small document would add up to a drift. */
  let pinch = { view, grip }
  let speed = { x: 0, y: 0, at: 0 }
  let travelled = 0
  let lastTap: (Point & { at: number }) | undefined

  const local = (e: MouseEvent): Point => {
    const box = stage.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  const readGrip = () => {
    const [a, b = a] = [...down.values()]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) }
  }

  const onDown = (e: PointerEvent) => {
    if (!doc || e.button !== 0 || down.size === 2) return
    stop()
    stage.setPointerCapture?.(e.pointerId)
    down.set(e.pointerId, local(e))
    // Two fingers are never a tap.
    travelled = down.size === 1 ? 0 : Infinity
    grip = readGrip()
    pinch = { view, grip }
    speed = { x: 0, y: 0, at: e.timeStamp }
    stage.classList.add('is-held')
  }
  const onMove = (e: PointerEvent) => {
    if (!down.has(e.pointerId)) return
    down.set(e.pointerId, local(e))
    const next = readGrip()
    const dx = next.x - grip.x
    const dy = next.y - grip.y
    travelled += Math.hypot(dx, dy)
    if (down.size === 2) {
      const { view: from, grip: start } = pinch
      const s = clamp(from.s * (next.spread / Math.max(1, start.spread)), limits.fit, limits.max)
      const k = s / from.s
      // The spot that was between the fingers stays between them.
      paint(panBy({ s, x: next.x - (start.x - from.x) * k, y: next.y - (start.y - from.y) * k }, 0, 0))
    } else paint(panBy(view, dx, dy))
    const dt = Math.max(1, e.timeStamp - speed.at)
    speed = { x: 0.7 * (dx / dt) + 0.3 * speed.x, y: 0.7 * (dy / dt) + 0.3 * speed.y, at: e.timeStamp }
    grip = next
  }
  const glide = () => {
    let { x, y } = speed
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.max(0, now - last)
      last = now
      paint(panBy(view, x * dt, y * dt))
      const drag = Math.exp(-dt / 180)
      x *= drag
      y *= drag
      if (Math.hypot(x, y) > 0.02) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }
  const onUp = (e: PointerEvent) => {
    // Also runs on cancel and lost capture, so an interrupted gesture never leaves the document stuck to a finger.
    if (!down.delete(e.pointerId)) return
    if (down.size) {
      grip = readGrip() // the finger that is left carries on dragging, without a jump
      return
    }
    stage.classList.remove('is-held')
    const tapBefore = lastTap
    lastTap = undefined
    if (e.type !== 'pointerup') return
    if (travelled > TAP_SLOP_PX) {
      if (e.timeStamp - speed.at < 60 && !calm()) glide()
      return
    }
    const p = local(e)
    if (!tapBefore || e.timeStamp - tapBefore.at > DOUBLE_TAP_MS || Math.hypot(p.x - tapBefore.x, p.y - tapBefore.y) > DOUBLE_TAP_PX) {
      lastTap = { ...p, at: e.timeStamp }
      return
    }
    if (!level?.atMin) return showAll()
    // A very tall document goes at least to the full width of the stage.
    moveTo(zoomTo(view, Math.max(limits.fit * DOUBLE_TAP_ZOOM, doc ? stage.clientWidth / doc.w : 0), p.x, p.y))
  }

  /* Laptop: a trackpad pinch arrives as ctrl + wheel; a plain two-finger scroll pans. */
  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    stop()
    const p = local(e)
    const px = e.deltaMode === 1 ? 16 : 1 // a mouse wheel may count in lines
    if (e.ctrlKey || e.metaKey) paint(zoomTo(view, view.s * Math.exp((-e.deltaY * px) / 120), p.x, p.y))
    else paint(panBy(view, -e.deltaX * px, -e.deltaY * px))
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const pan = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
    if (pan) moveTo(panBy(goal ?? view, pan[0] * PAN_KEY_PX, pan[1] * PAN_KEY_PX))
    else if (e.key === '+') zoomBy(STEP)
    else if (e.key === '-') zoomBy(1 / STEP)
    else if (e.key === '0') showAll()
    else return
    e.preventDefault()
  }

  const listening = new AbortController()
  const { signal } = listening
  stage.addEventListener('pointerdown', onDown, { signal })
  stage.addEventListener('pointermove', onMove, { signal })
  stage.addEventListener('pointerup', onUp, { signal })
  stage.addEventListener('pointercancel', onUp, { signal })
  stage.addEventListener('lostpointercapture', onUp, { signal })
  stage.addEventListener('wheel', onWheel, { signal, passive: false })
  stage.addEventListener('keydown', onKey, { signal })

  return {
    load(next) {
      const same = doc?.w === next.w && doc.h === next.h
      // An image with no size of its own (some SVGs) fills the stage.
      doc = next.w && next.h ? next : size()
      lastRoom = size()
      measure(!same)
    },
    zoomIn: () => zoomBy(STEP),
    zoomOut: () => zoomBy(1 / STEP),
    showAll,
    destroy() {
      stop()
      resized.disconnect()
      listening.abort()
    },
  }
}
