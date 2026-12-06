import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { useLeadAuth } from '../auth/useLeadAuth'
import { StatusPanel } from '../components/StatusPanel'

/** Auth0 finishes the code exchange on load and then redirects through onRedirectCallback. */
export default function Callback() {
  const { t } = useTranslation()
  const { isAuthenticated, isLoading, error, signIn } = useLeadAuth()
  if (error) {
    return (
      <StatusPanel
        tone="error"
        title={t('signIn.failed')}
        actions={[{ label: t('common.retry'), onClick: () => void signIn() }]}
      />
    )
  }
  if (!isLoading && isAuthenticated) return <Navigate to="/lead" replace />
  if (!isLoading && !isAuthenticated) return <Navigate to="/signin" replace />
  return <StatusPanel tone="loading" title={t('callback.title')} text={t('callback.text')} />
}
