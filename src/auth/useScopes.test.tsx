import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const getTokens = vi.fn()
const cfg = vi.hoisted(() => ({ previewMock: false }))
vi.mock('../config', () => ({ config: cfg }))
vi.mock('./useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens, userKey: 'auth0|fake' }),
}))

import { permissionsOf, useScopes } from './useScopes'

const b64url = (o: object) =>
  btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jwt = (payload: object) => `h.${b64url(payload)}.s`

describe('permissionsOf', () => {
  it('reads the permissions claim, including url-safe base64 without padding', () => {
    expect(permissionsOf(jwt({ permissions: ['read:cases', 'write:notes'] }))).toEqual(['read:cases', 'write:notes'])
    // Characters that differ between base64 and base64url.
    const tricky = jwt({ permissions: ['a>?b~~'], x: '???>>>' })
    expect(permissionsOf(tricky)).toEqual(['a>?b~~'])
  })

  it('keeps only string entries', () => {
    expect(permissionsOf(jwt({ permissions: ['ok', 1, null, { a: 1 }] }))).toEqual(['ok'])
  })

  it('returns [] when the claim is missing or not an array', () => {
    expect(permissionsOf(jwt({}))).toEqual([])
    expect(permissionsOf(jwt({ permissions: 'read:cases' }))).toEqual([])
  })

  it.each([
    ['empty string', ''],
    ['no payload segment', 'abc'],
    ['payload is not base64', 'h.%%%.s'],
    ['payload is not JSON', `h.${btoa('not json')}.s`],
    ['payload is JSON null', `h.${btoa('null')}.s`],
  ])('returns [] for a malformed token (%s)', (_name, token) => {
    expect(permissionsOf(token)).toEqual([])
  })
})

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useScopes', () => {
  afterEach(() => {
    cfg.previewMock = false
  })

  it('allows everything while the token is unknown, then enforces the claim', async () => {
    getTokens.mockResolvedValue({ accessToken: jwt({ permissions: ['read:cases'] }), idToken: 'id' })
    const { result } = renderHook(() => useScopes(), { wrapper: wrapper() })
    expect(result.current.can('write:anything')).toBe(true)
    await waitFor(() => expect(result.current.can('write:anything')).toBe(false))
    expect(result.current.can('read:cases')).toBe(true)
  })

  it('denies all scopes for a token without permissions once loaded', async () => {
    getTokens.mockResolvedValue({ accessToken: 'garbage', idToken: 'id' })
    const { result } = renderHook(() => useScopes(), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.can('read:cases')).toBe(false))
  })

  it('keeps allowing while the token cannot be fetched', async () => {
    getTokens.mockRejectedValue(new Error('login_required'))
    const { result } = renderHook(() => useScopes(), { wrapper: wrapper() })
    await waitFor(() => expect(getTokens).toHaveBeenCalled())
    expect(result.current.can('read:cases')).toBe(true)
  })

  it('allows every scope in preview mode even when the token has none', async () => {
    cfg.previewMock = true
    getTokens.mockResolvedValue({ accessToken: jwt({ permissions: [] }), idToken: 'id' })
    const { result } = renderHook(() => useScopes(), { wrapper: wrapper() })
    await waitFor(() => expect(getTokens).toHaveBeenCalled())
    expect(result.current.can('anything')).toBe(true)
  })
})
