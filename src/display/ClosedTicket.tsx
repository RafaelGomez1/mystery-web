import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { APP_NAME } from '../config'
import '../styles/closed.css'

type Props = {
  title: string
  text: string
  /** The word stamped on the ticket: why it is no longer good. */
  stamp: string
  /** The title needs three lines on the wall: it is set smaller. */
  long?: boolean
  /** The one way on. */
  children: ReactNode
}

/**
 * The wall without a case: the join's ticket, used. Its stub is torn off, the code is struck out (it is never stored,
 * so there is nothing to show) and the reason is stamped on it. The way on leads to the blank ticket.
 */
export function ClosedTicket({ title, text, stamp, long, children }: Props) {
  const { t } = useTranslation()
  return (
    <main className="djoin djoin--closed" id="main">
      <div className="djoin__stage">
        <p className="djoin__brand" translate="no">
          {APP_NAME}
        </p>
        <div className="djoin__head" role="status">
          <span className="djoin__rule" aria-hidden="true" />
          <h1 className={`djoin__title${long ? ' djoin__title--long' : ''}`}>{title}</h1>
          <p className="djoin__lead">{text}</p>
        </div>
        <div className="djoin__desk">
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
        </div>
        <div className="djoin__way">{children}</div>
      </div>
    </main>
  )
}
