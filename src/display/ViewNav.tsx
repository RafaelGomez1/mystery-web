import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { IconAccuse, IconFolder, IconPin } from '../components/Icons'
import { VIEW_KEYS, viewsFor, type ViewId } from './displayModel'

const ICONS = { board: IconPin, evidences: IconFolder, accusation: IconAccuse } as const

/**
 * Two views (three once the accusation has started), switched by the controller: left and right on the d-pad
 * (or the arrow keys) while the bar has focus, `1`, `2` and `4` from anywhere, click or touch. Down leaves for the view (the remote's own rule).
 * Drawn as folder tabs on the board's top edge: the active one is joined to the board.
 */
export function ViewNav({ views = viewsFor(false), view, onSelect, legend }: { views?: readonly ViewId[]; view: ViewId; onSelect: (view: ViewId) => void; legend: boolean }) {
  const { t } = useTranslation()
  const refs = useRef<Partial<Record<ViewId, HTMLButtonElement | null>>>({})

  // The focus ring never stays on a tab the wall has left (a number key, the idle return, a new stage).
  useEffect(() => {
    if (Object.values(refs.current).some((tab) => tab === document.activeElement)) refs.current[view]?.focus()
  }, [view])

  const onKeyDown = (event: KeyboardEvent, index: number) => {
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
            <span>{t(`display.nav.${id}`)}</span>
            <kbd className="vnav__key" aria-hidden="true">
              {VIEW_KEYS[index]}
            </kbd>
          </button>
        )
      })}
    </div>
    {legend && <p className="vnav__legend">{t('display.nav.legend')}</p>}
    </div>
  )
}
