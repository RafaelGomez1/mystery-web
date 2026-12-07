import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router'
import { useState } from 'react'
import { useLeadAuth } from '../auth/useLeadAuth'
import { IconGoogle } from '../components/Icons'
import { APP_NAME } from '../config'

export default function SignIn() {
  const { t } = useTranslation()
  const location = useLocation()
  const { configured, isAuthenticated, isLoading, signIn } = useLeadAuth()
  const [starting, setStarting] = useState(false)
  const [failed, setFailed] = useState(false)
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
    <main className="lead signin blinds" id="main">
      <p className="brand signin__brand" translate="no">
        {APP_NAME}
      </p>
      <div className="signin__inner">
        <span className="rule-red" aria-hidden="true" />
        <h1 className="display">{t('signIn.title')}</h1>
        <p className="signin__lede">{t('signIn.lead')}</p>
        <button
          type="button"
          className="btn btn--google"
          onClick={() => void start()}
          disabled={!configured || starting || isLoading}
        >
          <IconGoogle />
          <span>{starting ? t('signIn.starting') : t('signIn.google')}</span>
        </button>
        {!configured && (
          <p className="form-note" role="alert">
            {t('signIn.notConfigured')}
          </p>
        )}
        {failed && (
          <p className="form-note" role="alert">
            {t('signIn.failed')}
          </p>
        )}
      </div>
    </main>
  )
}
