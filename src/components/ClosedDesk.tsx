import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { APP_NAME } from '../config'
import { UsedTicket } from './UsedTicket'

type Props = {
  title: string
  text: string
  stamp: string
}

/** The Lead without a case: the sign-in's desk with the board's used ticket on it, and the way to the cases. */
export function ClosedDesk({ title, text, stamp }: Props) {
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
        <div className="signin__desk">
          <UsedTicket stamp={stamp} />
        </div>
      </div>
    </main>
  )
}
