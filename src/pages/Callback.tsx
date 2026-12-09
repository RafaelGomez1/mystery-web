import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router'
import { useLeadAuth } from '../auth/useLeadAuth'
import { IdentityCheck } from '../components/IdentityCheck'
import { StatusPanel } from '../components/StatusPanel'

/** Auth0 finishes the code exchange on load and then redirects through onRedirectCallback. */
export default function Callback() {
  const { t } = useTranslation()
  const { search } = useLocation()
  const { isAuthenticated, isLoading, error, signIn } = useLeadAuth()
  if (error) {
    return (
      <StatusPanel
        lead
        tone="error"
        title={t('signIn.failed')}
        actions={[{ label: t('common.retry'), onClick: () => void signIn() }]}
      />
    )
  }
  // While Auth0 finishes a real redirect (code and state in the URL), onRedirectCallback sends the lead to the page
  // they asked for. Navigating to /lead here too would race with it and could win. Without a code nothing else
  // navigates, so go to the case list.
  const params = new URLSearchParams(search)
  const finishingRedirect = params.has('code') && params.has('state')
  if (!isLoading && isAuthenticated && !finishingRedirect) return <Navigate to="/lead" replace />
  if (!isLoading && !isAuthenticated && !finishingRedirect) return <Navigate to="/signin" replace />
  return <IdentityCheck phase="print" />
}
