import { useEffect } from 'react'
import { standardKey } from './remoteKeys'

/**
 * The TV remote, for the whole Display (docs/tv-remote.md): arrows move focus to what is on screen in that
 * direction, and keys a TV names its own way (Back, arrows, digits) count as the standard ones. A component handles an arrow itself only when it does
 * something else than move (the view tabs), and says so with `preventDefault`.
 */
export type Direction = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'
type Box = { left: number; top: number; right: number; bottom: number }

const DIRECTIONS = new Set<string>(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
const SCOPES = 'dialog[open], [aria-modal="true"], [data-remote-scope]'
/** The phone while it is up: on the wall, or open over a narrow screen. Its X and Back are the ways out, not its edges. */
const PHONE_UP = '.phone.is-raised .phone-stage, .phone--compact .phone-stage'
const CONTROLS = 'button, a[href], input, select, textarea, [tabindex]'
/** Sideways drift costs more than distance ahead: an arrow should feel straight. */
const DRIFT = 3

/** The index of the box an arrow leads to from `from`, or -1. */
export function nearest(from: Box, boxes: readonly Box[], direction: Direction): number {
  const vertical = direction === 'ArrowUp' || direction === 'ArrowDown'
  const sign = direction === 'ArrowDown' || direction === 'ArrowRight' ? 1 : -1
  const centre = (b: Box) => (vertical ? (b.top + b.bottom) / 2 : (b.left + b.right) / 2)
  let best = -1
  let bestScore = Infinity
  boxes.forEach((box, i) => {
    const ahead = (centre(box) - centre(from)) * sign
    // Two controls stacked in one column are not left or right of each other, however a tilt shifts their centres.
    const size = (b: Box) => (vertical ? b.bottom - b.top : b.right - b.left)
    if (ahead <= Math.max(1, Math.min(size(box), size(from)) / 4)) return
    const gap = vertical ? (sign > 0 ? box.top - from.bottom : from.top - box.bottom) : sign > 0 ? box.left - from.right : from.left - box.right
    // How far apart the two are across the direction of travel: none while they overlap.
    const aside = vertical ? Math.max(0, box.left - from.right, from.left - box.right) : Math.max(0, box.top - from.bottom, from.top - box.bottom)
    const offCentre = vertical ? Math.abs(box.left + box.right - from.left - from.right) / 2 : Math.abs(box.top + box.bottom - from.top - from.bottom) / 2
    const score = Math.max(0, gap) + aside * DRIFT + offCentre * 0.3
    if (score < bestScore) {
      bestScore = score
      best = i
    }
  })
  return best
}

/**
 * The screen of the phone lying docked on the wall: its buttons are below the edge, so the arrows skip them and
 * stop on the `3` circle on its corner instead. Once the phone is up, they are targets again.
 */
function lyingDown(el: HTMLElement): boolean {
  const frame = el.closest('.ph-frame')
  const phone = frame?.closest('.display__dock .phone')
  if (!frame || !phone) return false
  return !phone.classList.contains('phone--compact') && !phone.classList.contains('is-raised') && !frame.contains(document.activeElement)
}

/** Behind the raised phone's dimmed column: there, but not visible. */
function covered(el: HTMLElement, box: Box): boolean {
  if (typeof document.elementFromPoint !== 'function' || el.closest('.phone')) return false
  const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2)
  return Boolean(hit?.closest('.phone-backdrop, .ph-device'))
}

/** What a remote can land on right now: inside the open dialog, if there is one. */
export function remoteControls(): HTMLElement[] {
  const scopes = document.querySelectorAll(SCOPES)
  const root = scopes[scopes.length - 1] ?? document.body
  return [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter(
    (el) =>
      !el.matches(':disabled, [tabindex="-1"], .skip-link') &&
      !el.closest('[inert]') &&
      !lyingDown(el) &&
      el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility !== 'hidden' &&
      // A focusable scroll box around real controls is not a stop of its own.
      !(el.hasAttribute('tabindex') && el.querySelector('button, a[href]')),
  )
}

/** A focused scroll box keeps an arrow while there is something left to see that way. */
function canScroll(el: Element, direction: Direction): boolean {
  const vertical = direction === 'ArrowUp' || direction === 'ArrowDown'
  const room = vertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth
  if (room <= 1) return false
  const style = getComputedStyle(el)
  if (!/auto|scroll/.test(vertical ? style.overflowY : style.overflowX)) return false
  const at = vertical ? el.scrollTop : el.scrollLeft
  return direction === 'ArrowUp' || direction === 'ArrowLeft' ? at > 0 : at < room - 1
}

/**
 * The focused control was removed, or switched itself off (last page, full zoom): hand focus to the closest one left.
 * The docked phone is not offered to someone who was elsewhere: focusing it would raise it unasked.
 */
function recoverFocus(lost: HTMLElement, from: DOMRect, inPhone: boolean) {
  const active = document.activeElement
  if (active && active !== document.body && active !== lost) return
  const away = (el: HTMLElement) => {
    const to = el.getBoundingClientRect()
    return Math.hypot(to.left + to.right - from.left - from.right, to.top + to.bottom - from.top - from.bottom)
  }
  const phone = inPhone ? document.querySelector(PHONE_UP) : null
  remoteControls()
    .filter((el) => el !== lost && (phone ? phone.contains(el) : inPhone || !el.closest('.phone')))
    .sort((a, b) => away(a) - away(b))[0]
    ?.focus()
}

function move(event: KeyboardEvent) {
  const direction = event.key as Direction
  const active = document.activeElement as HTMLElement | null
  const controls = remoteControls()
  // Nothing focused (the focused control went away): the first arrow brings focus back.
  if (!active || active === document.body) {
    const home = controls.find((el) => el.matches('[role="tab"][aria-selected="true"]')) ?? controls[0]
    if (!home) return
    event.preventDefault()
    home.focus()
    return
  }
  if (canScroll(active, direction)) return
  const phone = active.closest(PHONE_UP)
  const from = active.getBoundingClientRect()
  const others = controls.filter((el) => el !== active && (!phone || phone.contains(el))).map((el) => ({ el, box: el.getBoundingClientRect() }))
  let next: HTMLElement | undefined
  // Asking what lies on top is the slow part on a TV: only the control it would land on is checked, then the next best.
  while (!next) {
    const at = nearest(from, others.map((o) => o.box), direction)
    if (at < 0) break
    const [best] = others.splice(at, 1)
    if (!covered(best.el, best.box)) next = best.el
  }
  // Up out of a view always ends on its tab, or on a finished case on the way out, wherever in the header
  // something else sits closer.
  if (direction === 'ArrowUp' && active.closest('.display__panel') && !next?.closest('.display__panel')) {
    next = controls.find((el) => el.matches('[role="tab"][aria-selected="true"], .band__leave')) ?? next
  }
  if (!next) return
  event.preventDefault()
  // The docked phone lies half below its clipped column: focusing it raises it, scrolling to it would break it.
  next.focus({ preventScroll: next.closest('.phone') !== null })
}

/**
 * A key a TV reports its own way is dispatched again under its standard name, for every listener to understand;
 * Back also closes the open dialog. When nothing takes the copy, the original is left alone, so Back at the top
 * level still leaves the app.
 */
function translate(event: KeyboardEvent) {
  const standard = standardKey(event)
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
  if (dialog && (standard === 'Escape' || event.key === 'Backspace')) {
    event.preventDefault()
    event.stopImmediatePropagation()
    dialog.close()
    return
  }
  if (!standard) return
  event.stopImmediatePropagation()
  const copy = new KeyboardEvent('keydown', { key: standard, bubbles: true, cancelable: true })
  if (!(event.target ?? window).dispatchEvent(copy)) event.preventDefault()
}

export function useRemote() {
  useEffect(() => {
    const onArrow = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      if (DIRECTIONS.has(event.key)) move(event)
    }
    // Where focus last was: a removed element can no longer say.
    let last: { el: HTMLElement; box: DOMRect; inPhone: boolean } | null = null
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement) last = { el: event.target, box: event.target.getBoundingClientRect(), inPhone: event.target.closest('.phone') !== null }
    }
    const watch = new MutationObserver(() => {
      if (!last || (last.el.isConnected && !last.el.matches(':disabled'))) return
      const { el, box, inPhone } = last
      last = null
      // After the component has had its chance to place focus itself.
      setTimeout(() => recoverFocus(el, box, inPhone), 0)
    })
    watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
    window.addEventListener('focusin', onFocus)
    window.addEventListener('keydown', translate, true)
    window.addEventListener('keydown', onArrow)
    return () => {
      watch.disconnect()
      window.removeEventListener('focusin', onFocus)
      window.removeEventListener('keydown', translate, true)
      window.removeEventListener('keydown', onArrow)
    }
  }, [])
}
