import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router'
import { useEffect, useState } from 'react'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useStalled } from '../auth/useStalled'
import { ArchiveDoor } from '../components/ArchiveDoor'
import { IconGoogle } from '../components/Icons'
import { APP_NAME } from '../config'

const REDIRECT_STALL_MS = 8_000

export default function SignIn() {
  const { t } = useTranslation()
  const location = useLocation()
  const { configured, isAuthenticated, isLoading, signIn } = useLeadAuth()
  const [starting, setStarting] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  // The redirect never left: let the Lead try again instead of waiting on a disabled button. Each press starts the
  // wait again, so a retry after a stall opens the door once more.
  const stalled = useStalled(starting, REDIRECT_STALL_MS, attempt)
  const busy = starting && !stalled
  const returnTo = (location.state as { returnTo?: string } | null)?.returnTo ?? '/lead'

  // Back from Google, the browser may restore this page from its cache mid-opening: show the shut door again.
  useEffect(() => {
    const restored = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      setStarting(false)
      setFailed(false)
    }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])

  if (isAuthenticated) return <Navigate to="/lead" replace />

  const start = async () => {
    setStarting(true)
    setAttempt((n) => n + 1)
    setFailed(false)
    try {
      await signIn(returnTo)
    } catch {
      setStarting(false)
      setFailed(true)
    }
  }

  return (
    <main className="lead signin" id="main">
      <header className="signin__bar">
        <p className="brand" translate="no">
          {APP_NAME}
        </p>
        <p className="label" aria-hidden="true">
          {t('signIn.archive')}
        </p>
      </header>
      <ArchiveDoor
        opening={busy}
        shut={failed || stalled}
        sign={
          <>
            <span className="rule-red" aria-hidden="true" />
            <h1>{t('signIn.title')}</h1>
            <p>{t('signIn.lead')}</p>
          </>
        }
      >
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
      </ArchiveDoor>
    </main>
  )
}
