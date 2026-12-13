import type { ReactNode } from 'react'
import { IconAlert, IconFolder } from './Icons'
import { PrintBox } from './PrintBox'

type Action = { label: string; onClick: () => void; variant?: 'primary' | 'secondary'; className?: string }

type Props = {
  tone: 'loading' | 'error' | 'empty'
  title: string
  text?: string
  actions?: Action[]
  children?: ReactNode
  /** Lead only: puts the desk stripes and lamp behind the panel. The panel itself is the same noir one everywhere. */
  lead?: boolean
}

/** In-character loading, error and empty states. Replaces generic spinners and toasts. Loading is the fingerprint. */
export function StatusPanel({ tone, title, text, actions, children, lead }: Props) {
  const Icon = tone === 'error' ? IconAlert : IconFolder
  return (
    <main className={`status-screen${lead ? ' lead lead-room' : ''}`} id="main">
      <section
        className={`status-panel status-panel--${tone}`}
        role={tone === 'error' ? 'alert' : 'status'}
        aria-live={tone === 'error' ? 'assertive' : 'polite'}
      >
        {tone === 'loading' ? (
          <PrintBox mode="scan" />
        ) : (
          <span className="status-panel__icon">
            <Icon size={32} />
          </span>
        )}
        <h1 className="status-panel__title">{title}</h1>
        {text && <p className="status-panel__text">{text}</p>}
        {children}
        {actions && (
          <div className="status-panel__actions">
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                className={`btn btn--${a.variant ?? 'primary'}${a.className ? ` ${a.className}` : ''}`}
                onClick={a.onClick}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
