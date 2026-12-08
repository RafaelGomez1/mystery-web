import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { Session, STALL_MS } from './Session'

const registerUser = vi.fn()
const signOut = vi.fn()
const signIn = vi.fn()
let authState = { configured: false, isLoading: false, isAuthenticated: true }

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return { ...mod, api: { ...mod.api, registerUser: (...a: unknown[]) => registerUser(...a) } }
})
vi.mock('./useLeadAuth', () => ({
  useLeadAuth: () => ({
    ...authState,
    userKey: 'auth0|1',
    signIn,
    signOut,
    getTokens: async () => ({ accessToken: 'access', idToken: 'id' }),
  }),
}))

function renderGate() {
  const client = new QueryClient()
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/lead']}>
        <Routes>
          <Route path="/signin" element={<p>pantalla de entrada</p>} />
          <Route path="/lead" element={<Session />}>
            <Route index element={<p>casos</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Session gate', () => {
  beforeEach(() => {
    registerUser.mockReset()
    signOut.mockReset()
    signIn.mockReset()
    sessionStorage.clear()
    authState = { configured: false, isLoading: false, isAuthenticated: true }
  })

  it('redirects to sign in when there is no session', () => {
    authState = { configured: false, isLoading: false, isAuthenticated: false }
    renderGate()
    expect(screen.getByText('pantalla de entrada')).toBeInTheDocument()
    expect(registerUser).not.toHaveBeenCalled()
  })

  it('goes straight to SSO, once, when a configured session cannot be restored', async () => {
    authState = { configured: true, isLoading: false, isAuthenticated: false }
    renderGate()
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('/lead'))
    expect(signIn).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem('mystery.sso')).toBe('1')
    expect(screen.getByText(/preparando tu mesa/i)).toBeInTheDocument()
  })

  it('falls back to the sign-in screen when the automatic SSO attempt already happened', () => {
    sessionStorage.setItem('mystery.sso', '1')
    authState = { configured: true, isLoading: false, isAuthenticated: false }
    renderGate()
    expect(screen.getByText('pantalla de entrada')).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it('clears the automatic SSO flag once signed in', async () => {
    sessionStorage.setItem('mystery.sso', '1')
    registerUser.mockResolvedValue({ id: 'u', email: 'a@b.c' })
    renderGate()
    expect(await screen.findByText('casos')).toBeInTheDocument()
    expect(sessionStorage.getItem('mystery.sso')).toBeNull()
  })

  it('registers the user with both tokens before showing the app', async () => {
    registerUser.mockResolvedValue({ id: 'u', email: 'a@b.c' })
    renderGate()
    expect(await screen.findByText('casos')).toBeInTheDocument()
    expect(registerUser).toHaveBeenCalledWith('access', 'id')
  })

  it('shows the missing email state with sign out', async () => {
    registerUser.mockRejectedValue(new ApiError(400, 'MISSING_EMAIL'))
    renderGate()
    expect(await screen.findByText(/no tiene un correo verificado/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /cerrar sesión/i }))
    expect(signOut).toHaveBeenCalled()
  })

  it('offers a retry on other failures and recovers', async () => {
    registerUser.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_SERVER_ERROR'))
    registerUser.mockResolvedValue({ id: 'u', email: 'a@b.c' })
    renderGate()
    await userEvent.click(await screen.findByRole('button', { name: /volver a intentarlo/i }))
    await waitFor(() => expect(screen.getByText('casos')).toBeInTheDocument())
  })

  it('shows the loading panel while auth is loading, without registering', () => {
    authState = { configured: false, isLoading: true, isAuthenticated: false }
    renderGate()
    expect(screen.getByText(/preparando tu mesa/i)).toBeInTheDocument()
    expect(registerUser).not.toHaveBeenCalled()
  })

  it('shows the loading panel while the registration is pending', () => {
    registerUser.mockReturnValue(new Promise(() => undefined))
    renderGate()
    expect(screen.getByText(/preparando tu mesa/i)).toBeInTheDocument()
    expect(screen.queryByText('casos')).not.toBeInTheDocument()
  })

  it('retries sign-in once on a 401, remembering it for the tab', async () => {
    registerUser.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED'))
    renderGate()
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('/lead'))
    expect(signIn).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem('mystery.relogin')).toBe('1')
    expect(screen.getByText(/preparando tu mesa/i)).toBeInTheDocument()
  })

  it('shows the error instead of looping when a re-login already happened', async () => {
    sessionStorage.setItem('mystery.relogin', '1')
    registerUser.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED'))
    renderGate()
    expect(await screen.findByRole('button', { name: /volver a intentarlo/i })).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it('clears the re-login flag after a successful registration once registration succeeds', async () => {
    sessionStorage.setItem('mystery.relogin', '1')
    registerUser.mockResolvedValue({ id: 'u', email: 'a@b.c' })
    renderGate()
    expect(await screen.findByText('casos')).toBeInTheDocument()
    expect(sessionStorage.getItem('mystery.relogin')).toBeNull()
  })

  it('lets the user sign out from the generic failure state', async () => {
    registerUser.mockRejectedValue(new ApiError(500, 'INTERNAL_SERVER_ERROR'))
    renderGate()
    await userEvent.click(await screen.findByRole('button', { name: /cerrar sesión/i }))
    expect(signOut).toHaveBeenCalled()
  })

  describe('when the wait never ends', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('offers a way out when Auth0 never finishes loading', () => {
      authState = { configured: false, isLoading: true, isAuthenticated: false }
      renderGate()
      expect(screen.getByText('Preparando tu mesa…')).toBeInTheDocument()
      act(() => void vi.advanceTimersByTime(STALL_MS))
      expect(screen.getByText('Esto está tardando demasiado')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument()
    })

    it('offers a way out when the registration never answers, and resets local state', () => {
      registerUser.mockReturnValue(new Promise(() => {}))
      localStorage.setItem('mystery.seats.v2', '{}')
      const assign = vi.fn()
      vi.stubGlobal('location', { ...window.location, assign })
      renderGate()
      act(() => void vi.advanceTimersByTime(STALL_MS))
      expect(screen.getByText('Esto está tardando demasiado')).toBeInTheDocument()
      act(() => screen.getByRole('button', { name: 'Empezar de nuevo' }).click())
      expect(localStorage.getItem('mystery.seats.v2')).toBeNull()
      expect(assign).toHaveBeenCalledWith('/signin')
      vi.unstubAllGlobals()
    })

    it('does not show the stall screen before the timeout', () => {
      authState = { configured: false, isLoading: true, isAuthenticated: false }
      renderGate()
      act(() => void vi.advanceTimersByTime(STALL_MS - 1))
      expect(screen.queryByText('Esto está tardando demasiado')).not.toBeInTheDocument()
    })
  })
})
