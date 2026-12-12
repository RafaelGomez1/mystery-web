import { useRef, type ComponentType, type KeyboardEvent, type ReactNode } from 'react'

export type DeskSection<Id extends string> = {
  id: Id
  label: string
  Icon: ComponentType<{ size?: number }>
  /** Screen-reader text for a "new" dot on the section's tab. */
  newLabel?: string
}

/**
 * The desk both roles sit at: a top bar, a rail of sections (a bottom tab bar on a phone) and the main area.
 * Each role brings its own sections and panels. Scoped by the `.lead` class on an ancestor.
 */
export function DeskShell<Id extends string>({
  brand,
  status,
  sections,
  active,
  onSelect,
  label,
  children,
}: {
  brand: ReactNode
  status: ReactNode
  sections: readonly DeskSection<Id>[]
  active: Id
  onSelect: (id: Id) => void
  label: string
  children: ReactNode
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = sections[(index + step + sections.length) % sections.length].id
    onSelect(next)
    refs.current[next]?.focus()
  }
  return (
    <div className="desk">
      <header className="desk__top">
        {brand}
        <div className="desk__room">{status}</div>
      </header>

      <aside className="desk__rail">
        <div className="desk__tabs" role="tablist" aria-label={label}>
          {sections.map(({ id, Icon, label: text, newLabel }, index) => (
            <button
              key={id}
              ref={(el) => {
                refs.current[id] = el
              }}
              type="button"
              role="tab"
              id={`tab-${id}`}
              className="tab"
              aria-selected={active === id}
              aria-controls={`panel-${id}`}
              tabIndex={active === id ? 0 : -1}
              onClick={() => onSelect(id)}
              onKeyDown={(e) => onKey(e, index)}
            >
              <span className="tab__icon">
                <Icon size={24} />
                {newLabel && (
                  <>
                    <span className="tab__dot" aria-hidden="true" />
                    <span className="sr-only">{newLabel}</span>
                  </>
                )}
              </span>
              <span>{text}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* From 1024px the main column scrolls on its own: focusable so the keyboard can scroll it (it may hold no controls). */}
      <main className="desk__main" id="main" tabIndex={0}>
        {children}
      </main>
    </div>
  )
}

/** One section's panel: all panels stay mounted and the inactive ones are hidden by CSS. */
export function DeskPanel({ id, active, className = '', children }: { id: string; active: boolean; className?: string; children: ReactNode }) {
  return (
    <section id={`panel-${id}`} role="tabpanel" className={`panel panel--${id}${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`} aria-labelledby={`tab-${id}`}>
      {children}
    </section>
  )
}
