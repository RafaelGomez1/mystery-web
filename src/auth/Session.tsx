import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../api/client'
import { casesQuery, catalogueQuery } from '../api/hooks'
import { IdentityCheck } from '../components/IdentityCheck'
import { StatusPanel } from '../components/StatusPanel'
import { config } from '../config'
import { loadLeadPage } from '../pages/leadPages'
import { useLeadAuth } from './useLeadAuth'
import { useStalled } from './useStalled'

const RELOGIN_KEY = 'mystery.relogin'
const SSO_KEY = 'mystery.sso'
/** How long the gate may wait on Auth0 or the user registration before offering a way out. */
export const STALL_MS = 15_000
/** The identified beat before the Lead page: at least this long, while the page code and the cases load. */
export const ENTER_MS = 600
/** If the cases are slower than this, go on anyway: the case list shows its own loading state. The page code has no
 * cap: the route cannot render without it, and waiting here keeps the print up instead of the generic fallback. */
export const ENTER_MAX_MS = 2500

/**
 * Gate for every Lead route: requires a sign-in, then registers the user (the API asks for it after
 * every sign-in) before showing anything. MISSING_EMAIL has its own state; other failures can retry.
 */
export function Session() {
  const { t } = useTranslation()
  const location = useLocation()
  const auth = useLeadAuth()
  const { configured, isAuthenticated, isLoading, userKey, getTokens, signOut, signIn } = auth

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

  // Session restore failed (expired or revoked): go straight to SSO and come back to this URL, rather than
  // stopping on /signin. One automatic attempt per tab; if we are back and still signed out, show /signin.
  const [ssoAttempted] = useState(() => sessionStorage.getItem(SSO_KEY) === '1')
  const goingToSso = configured && !config.previewMock && !isLoading && !isAuthenticated && !ssoAttempted
  // `signIn` changes identity whenever the Auth0 client state does; without this, each change would start another
  // loginWithRedirect and overwrite the state/nonce the first one stored, so the callback would fail its check.
  const ssoStarted = useRef(false)
  useEffect(() => {
    if (goingToSso && !ssoStarted.current) {
      ssoStarted.current = true
      sessionStorage.setItem(SSO_KEY, '1')
      void signIn(location.pathname + location.search)
    }
  }, [goingToSso, signIn, location.pathname, location.search])
  useEffect(() => {
    if (isAuthenticated) sessionStorage.removeItem(SSO_KEY)
  }, [isAuthenticated])

  // Start downloading the page this gate opens right away, while the user is still being identified.
  useEffect(() => {
    loadLeadPage(location.pathname).catch(() => undefined)
  }, [location.pathname])

  // Identified: hold the stamp for a beat while the page code and the cases load, so the page opens ready (no generic
  // fallback, no second loader). Only when the registration finishes on this mount; a gate that mounts already
  // registered (navigation within /lead) skips it.
  const queryClient = useQueryClient()
  const [entered, setEntered] = useState(() => registration.isSuccess)
  const prepare = useEffectEvent((wait: (ms: number) => Promise<void>) =>
    Promise.all([
      // A failed download is left to the route, as before.
      loadLeadPage(location.pathname).catch(() => undefined),
      Promise.race([
        Promise.all([
          queryClient.prefetchQuery({ ...casesQuery(getTokens), retry: false }),
          // The catalogue pages need the catalogue too: fetch it alongside the cases, not after the gate.
          location.pathname.startsWith('/lead/catalogo')
            ? queryClient.prefetchQuery({ ...catalogueQuery(getTokens), retry: false })
            : undefined,
        ]),
        wait(ENTER_MAX_MS),
      ]),
      wait(ENTER_MS),
    ]),
  )
  useEffect(() => {
    if (!registration.isSuccess || entered) return
    let live = true
    const timers: ReturnType<typeof setTimeout>[] = []
    const wait = (ms: number) => new Promise<void>((resolve) => timers.push(setTimeout(resolve, ms)))
    void prepare(wait).then(() => {
      if (live) setEntered(true)
    })
    return () => {
      live = false
      timers.forEach(clearTimeout)
    }
  }, [registration.isSuccess, entered])

  const waiting = isLoading || (isAuthenticated && (registration.isPending || unauthorized))
  const stalled = useStalled(waiting, STALL_MS)
  if (waiting && stalled) {
    return (
      <IdentityCheck phase="stalled">
        <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
          {t('bootstrap.reload')}
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => {
            // Local reset only: Auth0's own logout may be the thing that is hanging.
            localStorage.clear()
            sessionStorage.clear()
            window.location.assign('/signin')
          }}
        >
          {t('bootstrap.reset')}
        </button>
      </IdentityCheck>
    )
  }

  if (isLoading || goingToSso) return <IdentityCheck phase="print" />
  if (!isAuthenticated) {
    return <Navigate to="/signin" replace state={{ returnTo: location.pathname + location.search }} />
  }
  if (registration.isPending || unauthorized) return <IdentityCheck phase="match" />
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
          { label: t('common.signOut'), onClick: () => void signOut(), variant: 'secondary', className: 'signout' },
        ]}
      />
    )
  }
  if (!entered) return <IdentityCheck phase="enter" />
  return <Outlet />
}
