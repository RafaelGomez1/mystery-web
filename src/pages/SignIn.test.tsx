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

const googleButton = () => screen.getByRole('button', { name: /Continuar con Google|Tomando tu huella/ })

describe('SignIn', () => {
  beforeEach(() => {
    signIn.mockReset()
    authState = { configured: true, isAuthenticated: false, isLoading: false }
  })

  it('offers Google sign in and starts it returning to /lead by default', async () => {
    signIn.mockResolvedValue(undefined)
    renderSignIn()
    expect(screen.getByRole('heading', { name: 'Identifíquese' })).toBeInTheDocument()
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
    expect(screen.getByRole('button', { name: /Tomando tu huella/ })).toBeDisabled()
  })

  it('shows an error and re-enables the button when sign in fails', async () => {
    signIn.mockRejectedValue(new Error('boom'))
    renderSignIn()
    await userEvent.click(googleButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('No te tenemos fichado')
    await waitFor(() => expect(googleButton()).toBeEnabled())
  })

  it('warns and disables sign in when auth is not configured', () => {
    authState = { configured: false, isAuthenticated: false, isLoading: false }
    renderSignIn()
    expect(screen.getByRole('alert')).toHaveTextContent('Comisaría cerrada')
    expect(googleButton()).toBeDisabled()
  })

  it('disables the button while the session is loading', () => {
    authState = { configured: true, isAuthenticated: false, isLoading: true }
    renderSignIn()
    expect(googleButton()).toBeDisabled()
  })

  it('leaves joining as a detective to /join: no join link or role explainer here', () => {
    renderSignIn()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByText('¿Cómo funciona?')).not.toBeInTheDocument()
  })

  it('takes the print while redirecting and leaves the card blank again when sign in fails', async () => {
    let reject: (e: Error) => void = () => undefined
    signIn.mockReturnValue(new Promise((_, r) => (reject = r)))
    const { container } = renderSignIn()
    const print = container.querySelector('.printbox')
    // The print slot is decoration; the heading and the button carry the page.
    expect(print).toHaveAttribute('aria-hidden', 'true')
    expect(print).toHaveAttribute('data-mode', 'blank')
    await userEvent.click(googleButton())
    expect(print).toHaveAttribute('data-mode', 'scan')
    await act(async () => reject(new Error('boom')))
    expect(print).toHaveAttribute('data-mode', 'blank')
  })

  it('keeps the card blank while the session is still loading', () => {
    authState = { configured: true, isAuthenticated: false, isLoading: true }
    const { container } = renderSignIn()
    expect(googleButton()).toHaveTextContent('Tomando tu huella')
    expect(container.querySelector('.printbox')).toHaveAttribute('data-mode', 'blank')
  })

  it('shows the blank card again when the browser restores the page from its cache', async () => {
    signIn.mockReturnValue(new Promise(() => undefined))
    const { container } = renderSignIn()
    await userEvent.click(googleButton())
    const print = container.querySelector('.printbox')
    expect(print).toHaveAttribute('data-mode', 'scan')
    // A normal page show changes nothing; a restored one resets the print and the button.
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
    })
    expect(print).toHaveAttribute('data-mode', 'scan')
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    expect(print).toHaveAttribute('data-mode', 'blank')
    expect(googleButton()).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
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
      expect(screen.getByRole('alert')).toHaveTextContent('La ventana de Google no se ha abierto. Pulsa otra vez.')
      // Pressing again takes the print again and starts a fresh wait.
      await userEvent.click(googleButton())
      expect(googleButton()).toBeDisabled()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(signIn).toHaveBeenCalledTimes(2)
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
