import { Auth0Provider, type AppState } from '@auth0/auth0-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { authConfigured, config } from '../config'

/**
 * The hidden-iframe fallback needs third-party cookies (blocked by Brave, Safari, ...) and otherwise waits
 * out this timeout. Keep it short: with tokens persisted, the iframe is only a last resort.
 */
export const AUTHORIZE_TIMEOUT_S = 5

/**
 * Auth0 with PKCE, the API audience and refresh-token rotation. Tokens live in localStorage so a reload
 * restores the session with one token request instead of a third-party-cookie iframe.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  if (!authConfigured || config.previewMock) return <>{children}</>
  const onRedirectCallback = (appState?: AppState) => {
    navigate(appState?.returnTo ?? '/lead', { replace: true })
  }
  return (
    <Auth0Provider
      domain={config.auth0Domain}
      clientId={config.auth0ClientId}
      authorizationParams={{
        audience: config.auth0Audience,
        redirect_uri: `${window.location.origin}/callback`,
        scope: 'openid profile email offline_access',
      }}
      cacheLocation="localstorage"
      useRefreshTokens
      useRefreshTokensFallback
      authorizeTimeoutInSeconds={AUTHORIZE_TIMEOUT_S}
      onRedirectCallback={onRedirectCallback}
    >
      {children}
    </Auth0Provider>
  )
}
