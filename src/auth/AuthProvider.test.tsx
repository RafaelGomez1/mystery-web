import { act, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const cfg = vi.hoisted(() => ({
  previewMock: false,
  auth0Domain: 'example.invalid',
  auth0ClientId: 'client-fake',
  auth0Audience: 'aud-fake',
}))
const flags = vi.hoisted(() => ({ authConfigured: true }))
vi.mock('../config', () => ({
  config: cfg,
  get authConfigured() {
    return flags.authConfigured
  },
}))

type ProviderProps = Record<string, unknown> & { children: ReactNode; onRedirectCallback: (s?: { returnTo?: string }) => void }
const captured = vi.hoisted(() => ({ props: undefined as unknown }))
vi.mock('@auth0/auth0-react', () => ({
  Auth0Provider: (props: ProviderProps) => {
    captured.props = props
    return <div data-testid="auth0">{props.children}</div>
  },
}))

import { AuthProvider } from './AuthProvider'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderProvider() {
  return render(
    <MemoryRouter initialEntries={['/callback']}>
      <AuthProvider>
        <Where />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('AuthProvider', () => {
  beforeEach(() => {
    cfg.previewMock = false
    flags.authConfigured = true
    captured.props = undefined
  })

  it('wraps children in Auth0 with PKCE-friendly, persisted-token settings', () => {
    renderProvider()
    expect(screen.getByTestId('auth0')).toBeInTheDocument()
    expect(captured.props).toMatchObject({
      domain: 'example.invalid',
      clientId: 'client-fake',
      cacheLocation: 'localstorage',
      authorizeTimeoutInSeconds: 5,
      useRefreshTokens: true,
      useRefreshTokensFallback: true,
      authorizationParams: {
        audience: 'aud-fake',
        redirect_uri: `${window.location.origin}/callback`,
        scope: 'openid profile email offline_access',
      },
    })
  })

  it('navigates to the returnTo path after the callback, defaulting to /lead', () => {
    renderProvider()
    const props = captured.props as ProviderProps
    act(() => props.onRedirectCallback({ returnTo: '/lead/cases/1' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/lead/cases/1')
    act(() => (captured.props as ProviderProps).onRedirectCallback(undefined))
    expect(screen.getByTestId('where')).toHaveTextContent('/lead')
    expect(screen.getByTestId('where').textContent).toBe('/lead')
  })

  it('renders children without Auth0 when auth is not configured', () => {
    flags.authConfigured = false
    renderProvider()
    expect(screen.queryByTestId('auth0')).not.toBeInTheDocument()
    expect(screen.getByTestId('where')).toBeInTheDocument()
  })

  it('renders children without Auth0 in preview mock', () => {
    cfg.previewMock = true
    renderProvider()
    expect(screen.queryByTestId('auth0')).not.toBeInTheDocument()
    expect(screen.getByTestId('where')).toBeInTheDocument()
  })
})
