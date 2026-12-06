import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../api/client'
import { StatusPanel } from '../components/StatusPanel'
import { useLeadAuth } from './useLeadAuth'

const RELOGIN_KEY = 'mystery.relogin'

/**
 * Gate for every Lead route: requires a sign-in, then registers the user (the API asks for it after
 * every sign-in) before showing anything. MISSING_EMAIL has its own state; other failures can retry.
 */
export function Session() {
  const { t } = useTranslation()
  const location = useLocation()
  const auth = useLeadAuth()
  const { isAuthenticated, isLoading, userKey, getTokens, signOut, signIn } = auth

  const registration = useQuery({
    queryKey: ['register-user', userKey],
    enabled: isAuthenticated,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: async () => {
      const { accessToken, idToken } = await getTokens()
      return api.registerUser(accessToken, idToken)
    },
  })

  const rejected = registration.error instanceof ApiError && registration.error.status === 401
  // One automatic re-login per tab: if the API still says 401 after it, show the error instead of looping.
  const [alreadyRetried] = useState(() => sessionStorage.getItem(RELOGIN_KEY) === '1')
  const unauthorized = rejected && !alreadyRetried
  useEffect(() => {
    if (unauthorized) {
      sessionStorage.setItem(RELOGIN_KEY, '1')
      void signIn(location.pathname)
    }
  }, [unauthorized, signIn, location.pathname])
  useEffect(() => {
    if (registration.isSuccess) sessionStorage.removeItem(RELOGIN_KEY)
  }, [registration.isSuccess])

  if (isLoading) return <StatusPanel tone="loading" title={t('bootstrap.title')} />
  if (!isAuthenticated) {
    return <Navigate to="/signin" replace state={{ returnTo: location.pathname + location.search }} />
  }
  if (registration.isPending || unauthorized) {
    return <StatusPanel tone="loading" title={t('bootstrap.title')} />
  }
  if (registration.isError) {
    if (registration.error instanceof ApiError && registration.error.code === 'MISSING_EMAIL') {
      return (
        <StatusPanel
          tone="error"
          title={t('bootstrap.missingEmailTitle')}
          text={t('bootstrap.missingEmailText')}
          actions={[{ label: t('common.signOut'), onClick: () => void signOut() }]}
        />
      )
    }
    return (
      <StatusPanel
        tone="error"
        title={t('bootstrap.failedTitle')}
        text={t('bootstrap.failedText')}
        actions={[
          { label: t('common.retry'), onClick: () => void registration.refetch() },
          { label: t('common.signOut'), onClick: () => void signOut(), variant: 'secondary' },
        ]}
      />
    )
  }
  return <Outlet />
}
