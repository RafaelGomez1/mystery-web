import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../api/client'
import { StatusPanel } from '../components/StatusPanel'
import { useLeadAuth } from './useLeadAuth'

const RELOGIN_KEY = 'mystery.relogin'
/** How long the gate may wait on Auth0 or the user registration before offering a way out. */
export const STALL_MS = 15_000

/** True once `waiting` has been true for `ms` without interruption. */
function useStalled(waiting: boolean, ms: number) {
  const [stalled, setStalled] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const id = setTimeout(() => setStalled(true), ms)
    return () => {
      clearTimeout(id)
      setStalled(false)
    }
  }, [waiting, ms])
  return stalled
}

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

  const waiting = isLoading || (isAuthenticated && (registration.isPending || unauthorized))
  const stalled = useStalled(waiting, STALL_MS)
  if (waiting && stalled) {
    return (
      <StatusPanel
        lead
        tone="error"
        title={t('bootstrap.stalledTitle')}
        text={t('bootstrap.stalledText')}
        actions={[
          { label: t('bootstrap.reload'), onClick: () => window.location.reload() },
          {
            label: t('bootstrap.reset'),
            variant: 'secondary',
            onClick: () => {
              // Local reset only: Auth0's own logout may be the thing that is hanging.
              localStorage.clear()
              sessionStorage.clear()
              window.location.assign('/signin')
            },
          },
        ]}
      />
    )
  }

  if (isLoading) return <StatusPanel lead tone="loading" title={t('bootstrap.title')} />
  if (!isAuthenticated) {
    return <Navigate to="/signin" replace state={{ returnTo: location.pathname + location.search }} />
  }
  if (registration.isPending || unauthorized) {
    return <StatusPanel lead tone="loading" title={t('bootstrap.title')} />
  }
  if (registration.isError) {
    if (registration.error instanceof ApiError && registration.error.code === 'MISSING_EMAIL') {
      return (
        <StatusPanel
        lead
          tone="error"
          title={t('bootstrap.missingEmailTitle')}
          text={t('bootstrap.missingEmailText')}
          actions={[{ label: t('common.signOut'), onClick: () => void signOut() }]}
        />
      )
    }
    return (
      <StatusPanel
        lead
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
