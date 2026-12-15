import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { APP_NAME } from '../config'
import '../styles/closed.css'

type Props = {
  title: string
  text: string
  /** What is stamped on the folder; nothing when there is nothing true to add. */
  stamp?: string
  /** The case's title, on the folder's label. Left out when it is not known. */
  caseTitle?: string
}

/** The Lead without a case: the sign-in's desk with the case file on it, tied up and stamped, and the way to the cases. */
export function ClosedFile({ title, text, stamp, caseTitle }: Props) {
  const { t } = useTranslation()
  return (
    <main className="lead lead-room signin signin--closed" id="main">
      <header className="signin__bar">
        <p className="brand" translate="no">
          {APP_NAME}
        </p>
      </header>
      <div className="signin__stage">
        <div className="signin__main">
          <div role="status">
            <span className="rule-red" aria-hidden="true" />
            <h1 className="signin__title">{title}</h1>
            <p className="signin__lead">{text}</p>
          </div>
          <div className="signin__act">
            <Link className="btn btn--primary" to="/lead">
              {t('desk.toCases')}
            </Link>
          </div>
        </div>
        <div className="signin__desk" aria-hidden="true">
          <div className="tied">
            <span className="tied__tab">{t('desk.file')}</span>
            <div className="tied__sheet" />
            <div className="tied__front">
              {caseTitle && (
                <p className="tied__label">
                  <span>{caseTitle}</span>
                </p>
              )}
              <span className="tied__string tied__string--down" />
              <span className="tied__string tied__string--across" />
              <svg className="tied__knot" viewBox="0 0 80 80">
                <path d="M40 40C20 14 4 26 12 38s20 8 28 2c20-26 36-14 28-2s-20 8-28 2M40 40 26 72M40 40l17 29" />
                <circle cx="40" cy="40" r="5" />
              </svg>
              {stamp && <span className="closed-stamp">{stamp}</span>}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
