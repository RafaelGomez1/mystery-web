import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SignIn from './SignIn'

const signIn = vi.fn()
let authState = { configured: true, isAuthenticated: false, isLoading: false }

vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ ...authState, signIn }),
}))

function renderSignIn(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/signin', state }]}>
      <Routes>
        <Route path="/signin" element={<SignIn />} />
        <Route path="/lead" element={<p>zona del líder</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const googleButton = () => screen.getByRole('button', { name: /Continuar con Google|Abriendo la puerta/ })

describe('SignIn', () => {
  beforeEach(() => {
    signIn.mockReset()
    authState = { configured: true, isAuthenticated: false, isLoading: false }
  })

  it('offers Google sign in and starts it returning to /lead by default', async () => {
    signIn.mockResolvedValue(undefined)
    renderSignIn()
    expect(screen.getByRole('heading', { name: 'Abre el expediente' })).toBeInTheDocument()
    await userEvent.click(googleButton())
    expect(signIn).toHaveBeenCalledWith('/lead')
  })

  it('returns to the page the gate redirected from', async () => {
    signIn.mockResolvedValue(undefined)
    renderSignIn({ returnTo: '/lead/abc' })
    await userEvent.click(googleButton())
    expect(signIn).toHaveBeenCalledWith('/lead/abc')
  })

  it('shows progress while redirecting and disables the button', async () => {
    signIn.mockReturnValue(new Promise(() => undefined))
    renderSignIn()
    await userEvent.click(googleButton())
    expect(screen.getByRole('button', { name: /Abriendo la puerta/ })).toBeDisabled()
  })

  it('shows an error and re-enables the button when sign in fails', async () => {
    signIn.mockRejectedValue(new Error('boom'))
    renderSignIn()
    await userEvent.click(googleButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('No hemos podido iniciar sesión')
    await waitFor(() => expect(googleButton()).toBeEnabled())
  })

  it('warns and disables sign in when auth is not configured', () => {
    authState = { configured: false, isAuthenticated: false, isLoading: false }
    renderSignIn()
    expect(screen.getByRole('alert')).toHaveTextContent('El acceso no está disponible')
    expect(googleButton()).toBeDisabled()
  })

  it('disables the button while the session is loading', () => {
    authState = { configured: true, isAuthenticated: false, isLoading: true }
    renderSignIn()
    expect(googleButton()).toBeDisabled()
  })

  it('explains the three roles in a disclosure', async () => {
    renderSignIn()
    const summary = screen.getByText('¿Cómo funciona?')
    await userEvent.click(summary)
    expect(screen.getByText('Tú diriges la investigación desde tu móvil.')).toBeVisible()
    expect(screen.getByText('La pantalla de la sala enseña el caso a todos.')).toBeVisible()
    expect(screen.getByText('Tus amigos se unen con un código desde el suyo.')).toBeVisible()
  })

  it('points a friend with an invite code to the detective join page', () => {
    renderSignIn()
    expect(screen.getByRole('link', { name: 'Soy detective: unirme con un código' })).toHaveAttribute('href', '/join')
  })

  it('re-enables sign in with an error when the redirect never leaves', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      signIn.mockReturnValue(new Promise(() => undefined))
      renderSignIn()
      await userEvent.click(googleButton())
      expect(googleButton()).toBeDisabled()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(8_100)
      })
      expect(googleButton()).toBeEnabled()
      // A stalled redirect names its cause and the next step, unlike a rejected sign in.
      expect(screen.getByRole('alert')).toHaveTextContent('la ventana de Google no se ha abierto. Pulsa el botón otra vez.')
    } finally {
      vi.useRealTimers()
    }
  })

  it('redirects an already signed-in user to the lead area', () => {
    authState = { configured: true, isAuthenticated: true, isLoading: false }
    renderSignIn()
    expect(screen.getByText('zona del líder')).toBeInTheDocument()
  })
})
