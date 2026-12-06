import { useTranslation } from 'react-i18next'
import type { StreamState } from '../live/useInvestigationStream'

/** Lamp lit = live, flickering = reconnecting, out = disconnected. Text twin for every state. */
export function ConnectionLamp({ state }: { state: StreamState }) {
  const { t } = useTranslation()
  return (
    <span className={`lamp lamp--${state}`} role="status">
      <span className="lamp__dot" aria-hidden="true" />
      <span className="lamp__text">{t(`connection.${state}`)}</span>
    </span>
  )
}
