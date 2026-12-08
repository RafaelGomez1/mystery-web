import type { ReactNode } from 'react'
import { IconAlert, IconLamp, IconFolder } from './Icons'

type Action = { label: string; onClick: () => void; variant?: 'primary' | 'secondary' }

type Props = {
  tone: 'loading' | 'error' | 'empty'
  title: string
  text?: string
  actions?: Action[]
  children?: ReactNode
  /** Lead surface: restyles the panel with the Lead tokens and puts the stripes and lamp behind it. */
  lead?: boolean
}

/** In-character loading, error and empty states. Replaces generic spinners and toasts. */
export function StatusPanel({ tone, title, text, actions, children, lead }: Props) {
  const Icon = tone === 'error' ? IconAlert : tone === 'empty' ? IconFolder : IconLamp
  return (
    <main className={`status-screen${lead ? ' lead lead-room' : ''}`} id="main">
      <section
        className={`status-panel status-panel--${tone}`}
        role={tone === 'error' ? 'alert' : 'status'}
        aria-live={tone === 'error' ? 'assertive' : 'polite'}
      >
        <span className="status-panel__icon">
          <Icon size={32} />
        </span>
        <h1 className="status-panel__title">{title}</h1>
        {lead && tone === 'loading' && (
          <div className="status-panel__scan" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
        {text && <p className="status-panel__text">{text}</p>}
        {children}
        {actions && (
          <div className="status-panel__actions">
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                className={`btn btn--${a.variant ?? 'primary'}`}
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
