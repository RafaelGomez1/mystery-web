import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router'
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
        </section>
        <Dossier open={busy} />
      </div>
    </main>
  )
}

/**
 * Decorative case file on the desk: a manila folder with papers, a clip, a filing label and a stamp. It lands on
 * mount and its cover swings open while the Google redirect starts (`open`), closing again if the redirect fails or
 * stalls. The button carries the state for assistive tech, so the whole object is `aria-hidden`.
 */
function Dossier({ open }: { open: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="dossier-spot" aria-hidden="true">
      <div className={open ? 'dossier is-open' : 'dossier'}>
        <div className="dossier__under dossier__stock" />
        <div className="dossier__back dossier__stock" />
        <div className="dossier__tab dossier__stock">
          {t('signIn.dossierTab')}
        </div>
        <div className="dossier__sheet" />
        <div className="dossier__print" />
        <div className="dossier__inside">
          <p className="dossier__typed">{t('signIn.insideLabel')}</p>
          <p className="dossier__inside-title">{t('callback.title')}</p>
          <p>{t('callback.text')}</p>
          <i className="dossier__scan" />
          <span className="dossier__bars">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className="dossier__cover">
          <div className="dossier__face dossier__stock">
            <dl className="dossier__label">
              <div>
                <dt>{t('signIn.labelCase')}</dt>
                <dd className="dossier__redacted" />
              </div>
              <div>
                <dt>{t('signIn.labelStatus')}</dt>
                <dd>{t('signIn.dossierStatus')}</dd>
              </div>
              <div>
                <dt>{t('signIn.labelArchive')}</dt>
                <dd>{t('signIn.labelArchiveValue')}</dd>
              </div>
            </dl>
            <p className="dossier__stamp">{t('signIn.stamp')}</p>
          </div>
          <div className="dossier__inner dossier__stock" />
        </div>
        {/* The wrapper animates, not the SVG, so the clip-on motion stays on the compositor. */}
        <span className="dossier__clip">
          <svg viewBox="0 0 26 84">
            <defs>
              <linearGradient id="dossier-wire" x1="0" x2="1">
                <stop offset="0" className="dossier__wire-edge" />
                <stop offset="0.45" className="dossier__wire-hi" />
                <stop offset="1" className="dossier__wire-edge" />
              </linearGradient>
            </defs>
            <path
              d="M7 22 V70 A6 6 0 0 0 19 70 V11 A8 8 0 0 0 3 11 V62 A4 4 0 0 0 11 62 V24"
              fill="none"
              stroke="url(#dossier-wire)"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </div>
    </div>
  )
}
