import { useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { IconAccuse, IconFolder, IconPin } from '../components/Icons'
import { viewsFor, type ViewId } from './displayModel'

const ICONS = { board: IconPin, evidences: IconFolder, accusation: IconAccuse } as const

/**
 * Two views (three once the accusation has started), switched by the controller: left and right on the d-pad
 * (or the arrow keys) while the bar has focus, `1` to `3` from anywhere, click or touch. Down moves into the view.
 */
export function ViewNav({ views = viewsFor(false), view, onSelect, legend }: { views?: readonly ViewId[]; view: ViewId; onSelect: (view: ViewId) => void; legend: boolean }) {
  const { t } = useTranslation()
  const refs = useRef<Partial<Record<ViewId, HTMLButtonElement | null>>>({})

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      document.querySelector<HTMLElement>('.display__panel [data-view-entry], .display__panel button:not([disabled])')?.focus()
      return
    }
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = views[(index + step + views.length) % views.length]
    onSelect(next)
    refs.current[next]?.focus()
  }

  return (
    <div className="vnav-wrap">
    <div className="vnav" role="tablist" aria-label={t('display.nav.label')}>
      {views.map((id, index) => {
        const Icon = ICONS[id]
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el
            }}
            type="button"
            role="tab"
            id={`view-tab-${id}`}
            className="vnav__tab"
            aria-selected={view === id}
            aria-controls={`view-panel-${id}`}
            tabIndex={view === id ? 0 : -1}
            onClick={() => onSelect(id)}
            onKeyDown={(e) => onKeyDown(e, index)}
          >
            <Icon size={24} />
            {/* The word shows only on the active view; the others keep it for assistive tech. */}
            <span className={view === id ? undefined : 'sr-only'}>{t(`display.nav.${id}`)}</span>
            <kbd className="vnav__key" aria-hidden="true">
              {index + 1}
            </kbd>
          </button>
        )
      })}
    </div>
    {legend && <p className="vnav__legend">{t('display.nav.legend')}</p>}
    </div>
  )
}
