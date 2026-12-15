import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ProfileMenu } from './ProfileMenu'

const signOut = vi.fn()
let userName: string | undefined = 'Marta'
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ userName, signOut }),
}))

describe('ProfileMenu', () => {
  it('is closed until the chip is pressed, and the chip announces its state', async () => {
    render(<ProfileMenu />)
    const chip = screen.getByRole('button', { name: 'Cuenta de Marta' })
    expect(chip).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Sesión iniciada')).not.toBeInTheDocument()
    await userEvent.click(chip)
    expect(chip).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Sesión iniciada')).toBeInTheDocument()
  })

  it('closes on Esc and gives focus back to the chip', async () => {
    render(<ProfileMenu />)
    const chip = screen.getByRole('button', { name: 'Cuenta de Marta' })
    await userEvent.click(chip)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByText('Sesión iniciada')).not.toBeInTheDocument()
    expect(chip).toHaveFocus()
  })

  it('closes on a press outside, and toggles from the chip', async () => {
    render(
      <>
        <button type="button">fuera</button>
        <ProfileMenu />
      </>,
    )
    const chip = screen.getByRole('button', { name: 'Cuenta de Marta' })
    await userEvent.click(chip)
    await userEvent.click(screen.getByRole('button', { name: 'fuera' }))
    expect(screen.queryByText('Sesión iniciada')).not.toBeInTheDocument()
    await userEvent.click(chip)
    await userEvent.click(chip)
    expect(screen.queryByText('Sesión iniciada')).not.toBeInTheDocument()
  })

  it('shows the initial and the name, falling back to the default name, and signs out', async () => {
    userName = undefined
    render(<ProfileMenu />)
    await userEvent.click(screen.getByRole('button', { name: 'Cuenta de Inspector' }))
    expect(screen.getByText('Inspector')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(signOut).toHaveBeenCalledOnce()
    userName = 'Marta'
  })
})
