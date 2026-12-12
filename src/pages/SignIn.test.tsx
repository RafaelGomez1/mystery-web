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
    expect(screen.getByRole('button', { name: /Abriendo la puerta/ })).toBeDisabled()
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

  it('opens the door while redirecting and shuts it again when sign in fails', async () => {
    let reject: (e: Error) => void = () => undefined
    signIn.mockReturnValue(new Promise((_, r) => (reject = r)))
    const { container } = renderSignIn()
    const door = container.querySelector('.door-scene')
    expect(door).not.toHaveClass('is-opening')
    // The sign and the button ride on the door; the rest of the scene is hidden from assistive tech.
    expect(door?.querySelector('.door-scene__office')).toHaveAttribute('aria-hidden', 'true')
    expect(door).toContainElement(screen.getByRole('heading', { name: 'Identifíquese' }))
    expect(door).toContainElement(googleButton())
    await userEvent.click(googleButton())
    expect(door).toHaveClass('is-opening')
    await act(async () => reject(new Error('boom')))
    expect(door).not.toHaveClass('is-opening')
    expect(door).toHaveClass('is-shut')
  })

  it('keeps the door shut while the session is still loading', () => {
    authState = { configured: true, isAuthenticated: false, isLoading: true }
    const { container } = renderSignIn()
    expect(googleButton()).toHaveTextContent('Abriendo la puerta')
    expect(container.querySelector('.door-scene')).not.toHaveClass('is-opening')
  })

  it('shows the shut door again when the browser restores the page from its cache', async () => {
    signIn.mockReturnValue(new Promise(() => undefined))
    const { container } = renderSignIn()
    await userEvent.click(googleButton())
    expect(container.querySelector('.door-scene')).toHaveClass('is-opening')
    // A normal page show changes nothing; a restored one resets the door and the button.
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
    })
    expect(container.querySelector('.door-scene')).toHaveClass('is-opening')
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    expect(container.querySelector('.door-scene')).not.toHaveClass('is-opening')
    expect(googleButton()).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('turns the officer toward the pointer, except while the door opens or motion is reduced', async () => {
    const matchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({ ...matchMedia(query), matches: false })) as typeof window.matchMedia
    try {
      signIn.mockReturnValue(new Promise(() => undefined))
      const { container, unmount } = renderSignIn()
      const frame = container.querySelector<HTMLElement>('.door-scene__frame')!
      vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 800))
      const pointAt = async (type: 'pointermove' | 'pointerdown', clientX: number) => {
        window.dispatchEvent(new MouseEvent(type, { clientX }))
        await act(() => new Promise((done) => requestAnimationFrame(() => done(undefined))))
      }
      await pointAt('pointermove', window.innerWidth)
      expect(frame.style.getPropertyValue('--door-drift')).toBe('96.0px')
      await pointAt('pointerdown', -window.innerWidth)
      expect(frame.style.getPropertyValue('--door-drift')).toBe('-96.0px')
      await userEvent.click(googleButton())
      const atPress = frame.style.getPropertyValue('--door-drift')
      await pointAt('pointermove', window.innerWidth)
      expect(frame.style.getPropertyValue('--door-drift')).toBe(atPress)
      unmount()
    } finally {
      window.matchMedia = matchMedia
    }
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
      // Pressing again opens the door again and starts a fresh wait.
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
