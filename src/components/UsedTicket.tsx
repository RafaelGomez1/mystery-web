import { useTranslation } from 'react-i18next'
import '../styles/closed.css'

type Props = {
  /** The word or date stamped on the ticket: why, or since when, it is no longer good. */
  stamp: string
}

/**
 * The board's ticket, used: its stub torn off, the code struck out (it is never stored, so there is nothing to show)
 * and stamped. The one object of every screen with no case left, on the Display and on the Lead.
 */
export function UsedTicket({ stamp }: Props) {
  const { t } = useTranslation()
  return (
    <div className="torn" aria-hidden="true">
      <p className="torn__stub">
        <span>{t('desk.displayStub')}</span>
      </p>
      <div className="torn__body">
        <p className="torn__row">
          <b>{t('display.join.codeLabel')}</b>
          <span className="torn__one">{t('briefing.display.validOne')}</span>
        </p>
        <div className="torn__code">
          <span className="torn__half" />
          <span className="torn__half" />
        </div>
        <span className="closed-stamp">{stamp}</span>
      </div>
    </div>
  )
}
