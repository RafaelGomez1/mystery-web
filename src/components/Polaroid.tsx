import { useId, useLayoutEffect, useRef } from 'react'
import '../styles/polaroid.css'

/**
 * A brass thumbtack seen from above: a stamped disc with a rolled rim and a low dome, lit from the top-left of the
 * room, its shadow falling down-right onto the print and a faint dimple where it presses the paper. The print
 * counter-rotates it (`.polaroid > .tack` in polaroid.css), so the light never turns with a tilted card. Decorative.
 */
export function Tack({ className = '' }: { className?: string }) {
  const id = useId()
  const u = (name: string) => `${id}${name}`
  return (
    <svg className={`tack ${className}`.trim()} viewBox="-12 -12 24 24" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={u('dome')} cx="36%" cy="32%" r="70%">
          <stop offset="0" stopColor="#fff4cc" />
          <stop offset="0.22" stopColor="#f0d27e" />
          <stop offset="0.55" stopColor="#c99a3c" />
          <stop offset="0.85" stopColor="#7d5c1c" />
          <stop offset="1" stopColor="#4d3810" />
        </radialGradient>
        <linearGradient id={u('rim')} x1="0.2" y1="0.1" x2="0.8" y2="0.95">
          <stop offset="0" stopColor="#fbe7a6" />
          <stop offset="0.45" stopColor="#b98b33" />
          <stop offset="1" stopColor="#3f2d0b" />
        </linearGradient>
        <radialGradient id={u('dimple')}>
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="0.8" stopColor="#000" stopOpacity="0.18" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <filter id={u('blur')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="0.9" />
        </filter>
        <filter id={u('soft')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      <circle r="13" fill={`url(#${u('dimple')})`} />
      <ellipse cx="2.6" cy="3.6" rx="10" ry="9.4" fill="#000" opacity="0.32" filter={`url(#${u('soft')})`} />
      <ellipse cx="1.4" cy="2" rx="10" ry="9.6" fill="#000" opacity="0.55" filter={`url(#${u('blur')})`} />
      <circle r="10" fill={`url(#${u('rim')})`} />
      <circle r="8.4" fill={`url(#${u('dome')})`} />
      <circle r="8.4" fill="none" stroke="#3f2d0b" strokeOpacity="0.55" strokeWidth="0.6" />
      <circle r="9.7" fill="none" stroke="#fff3c4" strokeOpacity="0.35" strokeWidth="0.5" strokeDasharray="9 40" transform="rotate(200)" />
      <ellipse cx="-3.2" cy="-3.6" rx="2.6" ry="1.5" fill="#fff" opacity="0.85" transform="rotate(-40 -3.2 -3.6)" filter={`url(#${u('blur')})`} />
      <circle cx="-3.4" cy="-3.7" r="0.8" fill="#fff" />
    </svg>
  )
}

const FLOOR_REM = 0.75 // 12px at the default root size: the project minimum
const STEP_PX = 0.5

/**
 * Fits a name to the polaroid's fixed bottom strip: one line as large as it fits, otherwise two balanced lines that
 * break only between words, never below 12px; if even that does not fit, two lines end in an ellipsis. The strip
 * never grows, so every card keeps the same shape.
 */
export function PolaroidName({ name, className, hidden }: { name: string; className: string; hidden?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h) return
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const floor = FLOOR_REM * root
      const set = (px: number) => (el.style.fontSize = `${px}px`)
      const wide = () => el.scrollWidth > w + 1
      const tall = () => el.scrollHeight > h + 1
      el.classList.remove('is-two', 'is-clamped')
      // One line: measure once at the largest size. The line's width scales with the size (letter-spacing is in
      // em), so an overflowing line gives the size that fits directly, with a 2% margin for rounding.
      const largest = Math.max(floor, h * 0.62)
      set(largest)
      const natural = el.scrollWidth
      if (natural <= w + 1) return
      let px = Math.floor(((largest * w) / natural) * 0.98 * 2) / 2
      if (px >= Math.max(floor, h * 0.4)) {
        set(px)
        return
      }
      // Two lines (rare: only long names on small cards): step down from the largest size two lines allow.
      el.classList.add('is-two')
      px = Math.max(floor, h * 0.44)
      set(px)
      while (px > floor && (wide() || tall())) set((px = Math.max(floor, px - STEP_PX)))
      if (wide() || tall()) el.classList.add('is-clamped')
    }
    fit()
    let box = `${el.clientWidth}x${el.clientHeight}`
    const observer = new ResizeObserver(() => {
      const next = `${el.clientWidth}x${el.clientHeight}`
      if (next === box) return
      box = next
      fit()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [name])
  return (
    <span ref={ref} className={className} aria-hidden={hidden ? 'true' : undefined}>
      {name}
    </span>
  )
}
