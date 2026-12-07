import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IconHelp } from './Icons'

const EDGE = 12

/** A small "?" that opens one-time instructions on demand, so they stop taking space on every visit. */
export function HelpTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const pop = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: PointerEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  // Keep the note inside the viewport: measure it in place, then slide it left by however far it overflows.
  useLayoutEffect(() => {
    const el = pop.current
    if (!open || !el) return
    el.style.transform = 'none'
    const { left, right } = el.getBoundingClientRect()
    const overflow = right - (document.documentElement.clientWidth - EDGE)
    el.style.transform = overflow > 0 ? `translateX(${-Math.min(overflow, Math.max(0, left - EDGE))}px)` : 'none'
  }, [open])

  return (
    <span className="helptip" ref={root}>
      <button
        type="button"
        className="icon-btn icon-btn--ghost helptip__btn"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <IconHelp size={20} />
      </button>
      {open && (
        <div id={id} ref={pop} role="note" className="helptip__pop">
          {children}
        </div>
      )}
    </span>
  )
}
