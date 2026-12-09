import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Callback from './Callback'

const signIn = vi.fn()
let authState: { isAuthenticated: boolean; isLoading: boolean; error?: Error } = { isAuthenticated: false, isLoading: true }

vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ ...authState, signIn }),
}))

function renderCallback() {
  return render(
    <MemoryRouter initialEntries={['/callback']}>
      <Routes>
        <Route path="/callback" element={<Callback />} />
        <Route path="/lead" element={<p>zona del líder</p>} />
        <Route path="/signin" element={<p>pantalla de entrada</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Callback', () => {
  beforeEach(() => {
    signIn.mockReset()
    authState = { isAuthenticated: false, isLoading: true }
  })

  it('shows a loading message while Auth0 exchanges the code', () => {
    renderCallback()
    expect(screen.getByRole('heading', { name: 'Tomando tu huella…' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Huella recibida')
    expect(screen.getByText('Estamos comprobando tu identidad.')).toBeInTheDocument()
  })

  it('goes to the lead area once authenticated', () => {
    authState = { isAuthenticated: true, isLoading: false }
    renderCallback()
    expect(screen.getByText('zona del líder')).toBeInTheDocument()
  })

  it('goes to sign in when the exchange finished without a session', () => {
    authState = { isAuthenticated: false, isLoading: false }
    renderCallback()
    expect(screen.getByText('pantalla de entrada')).toBeInTheDocument()
  })

  it('shows the failure and lets the user retry the sign in', async () => {
    authState = { isAuthenticated: false, isLoading: false, error: new Error('access_denied') }
    renderCallback()
    expect(screen.getByRole('alert')).toHaveTextContent('No hemos podido iniciar sesión')
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(signIn).toHaveBeenCalledTimes(1)
  })
})
