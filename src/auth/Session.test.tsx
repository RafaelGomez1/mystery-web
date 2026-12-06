import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { Session } from './Session'

const registerUser = vi.fn()
const signOut = vi.fn()
let authState = { isLoading: false, isAuthenticated: true }

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return { ...mod, api: { ...mod.api, registerUser: (...a: unknown[]) => registerUser(...a) } }
})
vi.mock('./useLeadAuth', () => ({
  useLeadAuth: () => ({
    ...authState,
    userKey: 'auth0|1',
    signIn: vi.fn(),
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
    authState = { isLoading: false, isAuthenticated: true }
  })

  it('redirects to sign in when there is no session', () => {
    authState = { isLoading: false, isAuthenticated: false }
    renderGate()
    expect(screen.getByText('pantalla de entrada')).toBeInTheDocument()
    expect(registerUser).not.toHaveBeenCalled()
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
})
