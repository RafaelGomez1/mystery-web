import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { seatStore } from '../seat/seatStore'

const cfg = vi.hoisted(() => ({ previewMock: false, publicAppUrl: 'http://app.invalid' }))
const flags = vi.hoisted(() => ({ authConfigured: true }))
vi.mock('../config', () => ({
  config: cfg,
  get authConfigured() {
    return flags.authConfigured
  },
}))

const auth0 = {
  isLoading: false,
  isAuthenticated: true,
  error: undefined as Error | undefined,
  user: { sub: 'auth0|fake', given_name: 'Ana', name: 'Ana Full' } as Record<string, string> | undefined,
  loginWithRedirect: vi.fn(),
  logout: vi.fn(),
  getAccessTokenSilently: vi.fn(),
  getIdTokenClaims: vi.fn(),
}
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => auth0 }))

import { useLeadAuth } from './useLeadAuth'

function setup() {
  const client = new QueryClient()
  const clear = vi.spyOn(client, 'clear')
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return { clear, ...renderHook(() => useLeadAuth(), { wrapper }) }
}

beforeEach(() => {
  cfg.previewMock = false
  flags.authConfigured = true
  auth0.isLoading = false
  auth0.isAuthenticated = true
  auth0.error = undefined
  auth0.user = { sub: 'auth0|fake', given_name: 'Ana', name: 'Ana Full' }
  auth0.loginWithRedirect.mockReset()
  auth0.logout.mockReset()
  auth0.getAccessTokenSilently.mockReset()
  auth0.getIdTokenClaims.mockReset()
})

describe('useLeadAuth (Auth0)', () => {
  it('exposes the Auth0 state', () => {
    const { result } = setup()
    expect(result.current).toMatchObject({
      configured: true,
      isLoading: false,
      isAuthenticated: true,
      userName: 'Ana',
      userKey: 'auth0|fake',
    })
  })

  it('falls back to the full name, then to undefined', () => {
    auth0.user = { sub: 's', name: 'Ana Full' }
    expect(setup().result.current.userName).toBe('Ana Full')
    auth0.user = undefined
    const { result } = setup()
    expect(result.current.userName).toBeUndefined()
    expect(result.current.userKey).toBeUndefined()
  })

  it('reports not configured', () => {
    flags.authConfigured = false
    expect(setup().result.current.configured).toBe(false)
  })

  it('signs in through Google with the return path', async () => {
    const { result } = setup()
    await act(() => result.current.signIn('/lead/cases'))
    expect(auth0.loginWithRedirect).toHaveBeenCalledWith({
      appState: { returnTo: '/lead/cases' },
      authorizationParams: { connection: 'google-oauth2' },
    })
    await act(() => result.current.signIn())
    expect(auth0.loginWithRedirect).toHaveBeenLastCalledWith(
      expect.objectContaining({ appState: { returnTo: '/lead' } }),
    )
  })

  it('signs out: clears seats and cache, then logs out returning to /signin', async () => {
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'LEAD' })
    const { result, clear } = setup()
    await act(() => result.current.signOut())
    expect(seatStore.get('i1', 'LEAD')).toBeUndefined()
    expect(clear).toHaveBeenCalled()
    expect(auth0.logout).toHaveBeenCalledWith({ logoutParams: { returnTo: `${window.location.origin}/signin` } })
  })

  it('gets the access token and the raw id token', async () => {
    auth0.getAccessTokenSilently.mockResolvedValue('access-fake')
    auth0.getIdTokenClaims.mockResolvedValue({ __raw: 'id-fake' })
    const { result } = setup()
    await expect(result.current.getTokens()).resolves.toEqual({ accessToken: 'access-fake', idToken: 'id-fake' })
  })

  it('uses an empty id token when there are no claims', async () => {
    auth0.getAccessTokenSilently.mockResolvedValue('access-fake')
    auth0.getIdTokenClaims.mockResolvedValue(undefined)
    const { result } = setup()
    await expect(result.current.getTokens()).resolves.toEqual({ accessToken: 'access-fake', idToken: '' })
  })
})

describe('useLeadAuth (preview mock)', () => {
  beforeEach(() => {
    cfg.previewMock = true
  })

  it('starts signed out and never touches Auth0', async () => {
    const { result } = setup()
    expect(result.current).toMatchObject({
      configured: true,
      isLoading: false,
      isAuthenticated: false,
      userName: undefined,
      userKey: 'preview',
    })
    await expect(result.current.getTokens()).resolves.toEqual({ accessToken: 'preview', idToken: 'preview' })
    expect(auth0.getAccessTokenSilently).not.toHaveBeenCalled()
  })

  it('signs in locally and remembers it for the tab', async () => {
    const { result } = setup()
    await act(() => result.current.signIn())
    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.userName).toBe('Lucía')
    expect(sessionStorage.getItem('mystery.preview.signedIn')).toBe('1')
    expect(auth0.loginWithRedirect).not.toHaveBeenCalled()
    // A new mount picks up the stored flag.
    expect(setup().result.current.isAuthenticated).toBe(true)
  })

  it('signs out locally and navigates to /signin', async () => {
    sessionStorage.setItem('mystery.preview.signedIn', '1')
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'LEAD' })
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    try {
      const { result, clear } = setup()
      await act(() => result.current.signOut())
      expect(sessionStorage.getItem('mystery.preview.signedIn')).toBeNull()
      expect(seatStore.get('i1', 'LEAD')).toBeUndefined()
      expect(clear).toHaveBeenCalled()
      expect(assign).toHaveBeenCalledWith('/signin')
      expect(auth0.logout).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
