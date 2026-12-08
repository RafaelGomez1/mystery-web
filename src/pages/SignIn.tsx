import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import { useState } from 'react'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useStalled } from '../auth/useStalled'
import { IconGoogle } from '../components/Icons'
import { APP_NAME } from '../config'

const REDIRECT_STALL_MS = 8_000

export default function SignIn() {
  const { t } = useTranslation()
  const location = useLocation()
  const { configured, isAuthenticated, isLoading, signIn } = useLeadAuth()
  const [starting, setStarting] = useState(false)
  const [failed, setFailed] = useState(false)
  // The redirect never left: let the Lead try again instead of waiting on a disabled button.
  const stalled = useStalled(starting, REDIRECT_STALL_MS)
  const busy = starting && !stalled
  const returnTo = (location.state as { returnTo?: string } | null)?.returnTo ?? '/lead'

  if (isAuthenticated) return <Navigate to="/lead" replace />

  const start = async () => {
    setStarting(true)
    setFailed(false)
    try {
      await signIn(returnTo)
    } catch {
      setStarting(false)
      setFailed(true)
    }
  }

  return (
    <main className="lead signin lead-room" id="main">
      <header className="signin__bar">
        <p className="brand" translate="no">
          {APP_NAME}
        </p>
        <p className="label" aria-hidden="true">
          {t('signIn.archive')}
        </p>
      </header>
      <div className="signin__grid">
        <section className="signin__inner">
          <span className="rule-red" aria-hidden="true" />
          <h1 className="display">{t('signIn.title')}</h1>
          <p className="signin__lede">{t('signIn.lead')}</p>
          <div className="signin__actions">
            <button
              type="button"
              className="btn btn--google"
              onClick={() => void start()}
              disabled={!configured || busy || isLoading}
              aria-busy={busy || isLoading}
            >
              <IconGoogle />
              <span>{busy || isLoading ? t('signIn.starting') : t('signIn.google')}</span>
            </button>
            <p className="signin__or" aria-hidden="true">
              {t('signIn.or')}
            </p>
            <Link className="btn btn--secondary" to="/join">
              {t('signIn.joinLink')}
            </Link>
          </div>
          {!configured && (
            <p className="form-note" role="alert">
              {t('signIn.notConfigured')}
            </p>
          )}
          {(failed || stalled) && (
            <p className="form-note" role="alert">
              {failed ? t('signIn.failed') : t('signIn.stalled')}
            </p>
          )}
          <details className="signin__how">
            <summary>{t('signIn.howTitle')}</summary>
            <ul>
              <li>{t('signIn.howLead')}</li>
              <li>{t('signIn.howDisplay')}</li>
              <li>{t('signIn.howDetective')}</li>
            </ul>
          </details>
        </section>
        <Dossier />
      </div>
    </main>
  )
}

/** Decorative closed case file: a desk object, so it may tilt, carry a clip and wear a stamp. */
function Dossier() {
  const { t } = useTranslation()
  return (
    <div className="dossier" aria-hidden="true">
      <div className="dossier__back" />
      <div className="dossier__tab">
        <span>{t('signIn.dossierNumber')}</span>
      </div>
      <div className="dossier__sheet" />
      <div className="dossier__clip" />
      <div className="dossier__front">
        <p className="dossier__status">{t('signIn.dossierStatus')}</p>
        <p className="dossier__name">{t('signIn.dossierName')}</p>
        <div className="dossier__bars">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="dossier__stamp">
        {t('signIn.stamp')}
        <small>{t('signIn.stampNote')}</small>
      </div>
    </div>
  )
}
