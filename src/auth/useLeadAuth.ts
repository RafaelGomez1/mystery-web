import { useAuth0 } from '@auth0/auth0-react'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { authConfigured, config } from '../config'
import { seatStore } from '../seat/seatStore'

const PREVIEW_KEY = 'mystery.preview.signedIn'

/** Thin wrapper so components never touch the Auth0 SDK directly. */
export function useLeadAuth() {
  const auth = useAuth0()
  const queryClient = useQueryClient()
  const [previewSignedIn, setPreviewSignedIn] = useState(() => sessionStorage.getItem(PREVIEW_KEY) === '1')

  const signIn = useCallback(
    async (returnTo = '/lead') => {
      if (config.previewMock) {
        sessionStorage.setItem(PREVIEW_KEY, '1')
        setPreviewSignedIn(true)
        return
      }
      await auth.loginWithRedirect({
        appState: { returnTo },
        authorizationParams: { connection: 'google-oauth2' },
      })
    },
    [auth],
  )

  const signOut = useCallback(async () => {
    seatStore.clear()
    queryClient.clear()
    if (config.previewMock) {
      sessionStorage.removeItem(PREVIEW_KEY)
      window.location.assign('/signin')
      return
    }
    // Same origin as the one that signed in (like redirect_uri), not the configured public URL: that one is
    // for shareable invite links and may point at another server instance.
    await auth.logout({ logoutParams: { returnTo: `${window.location.origin}/signin` } })
  }, [auth, queryClient])

  const getTokens = useCallback(async (): Promise<{ accessToken: string; idToken: string }> => {
    if (config.previewMock) return { accessToken: 'preview', idToken: 'preview' }
    const accessToken = (await auth.getAccessTokenSilently()) as string
    const claims = await auth.getIdTokenClaims()
    return { accessToken, idToken: claims?.__raw ?? '' }
  }, [auth])

  if (config.previewMock) {
    return {
      configured: true,
      isLoading: false,
      isAuthenticated: previewSignedIn,
      error: undefined,
      userName: previewSignedIn ? 'Lucía' : undefined,
      userKey: 'preview',
      signIn,
      signOut,
      getTokens,
    }
  }

  return {
    configured: authConfigured,
    isLoading: auth.isLoading,
    isAuthenticated: auth.isAuthenticated,
    error: auth.error,
    userName: auth.user?.given_name ?? auth.user?.name ?? undefined,
    userKey: auth.user?.sub,
    signIn,
    signOut,
    getTokens,
  }
}
