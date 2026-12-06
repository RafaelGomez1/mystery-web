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
    <main className="signin" id="main">
      <div className="signin__lamp" aria-hidden="true" />
      <article className="folder">
        <p className="folder__tab">{t('signIn.folderTab')}</p>
        <span className="folder__pin" aria-hidden="true" />
        <div className="folder__body">
          <p className="folder__brand" translate="no">{APP_NAME}</p>
          <h1 className="folder__title">{t('signIn.title')}</h1>
          <p className="folder__lead">{t('signIn.lead')}</p>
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
      </article>
    </main>
  )
}
