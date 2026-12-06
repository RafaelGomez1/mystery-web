import { Auth0Provider, type AppState } from '@auth0/auth0-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { authConfigured, config } from '../config'

/** Auth0 with PKCE, the API audience, refresh-token rotation and in-memory tokens. */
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
      cacheLocation="memory"
      useRefreshTokens
      useRefreshTokensFallback
      onRedirectCallback={onRedirectCallback}
    >
      {children}
    </Auth0Provider>
  )
}
