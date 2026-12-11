import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InvitePanel } from './InvitePanel'
import { joinLink } from './inviteUtils'

const issueInviteCode = vi.fn()
// A plain function: vi.fn tracks returned promises and flags a rejection as unhandled.
let failWith: Error | undefined

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return { ...mod, api: { ...mod.api, issueInviteCode: (...a: unknown[]) => (failWith ? Promise.reject(failWith) : issueInviteCode(...a)) } }
})
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }) }),
}))
vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:image/png;base64,AAAA' } }))

function setup() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <InvitePanel investigationId="inv-1" />
    </QueryClientProvider>,
  )
}

describe('inviteUtils', () => {
  it('keeps the code in the URL fragment', () => {
    const link = joinLink('abc/def')
    expect(link).toContain('/join#code=abc%2Fdef')
    expect(link).not.toContain('?')
  })
})

// The QR window is the phone's way; a laptop shows the QR in the card (see "on a laptop" below).
const asPhone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q }))

describe('InvitePanel', () => {
  beforeEach(() => {
    issueInviteCode.mockReset()
    failWith = undefined
    asPhone()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('issues a code and opens the QR dialog, with no countdown and the code not shown', async () => {
    issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Únete a la mesa' })
    expect(await within(dialog).findByAltText(/código qr/i)).toBeInTheDocument()
    expect(within(dialog).getByText('Escanéalo con el móvil. Vale durante 10 minutos.')).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.queryByText(/caduca en/i)).not.toBeInTheDocument()
    expect(screen.queryByText('secret-code')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Copiar código' }))
    expect(await within(dialog).findByRole('status')).toHaveTextContent('Código copiado')
    expect(await navigator.clipboard.readText()).toBe('secret-code')
    expect(issueInviteCode).toHaveBeenCalledWith('access', 'inv-1')
    expect(screen.getByText('Invitación activa')).toBeInTheDocument()
  })

  it('closes with the X and reopens from "Mostrar QR"', async () => {
    issueInviteCode.mockResolvedValue({ code: 'c', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Únete a la mesa' })
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }))
    expect(dialog).not.toHaveAttribute('open')
    await user.click(screen.getByRole('button', { name: 'Mostrar QR' }))
    expect(dialog).toHaveAttribute('open')
    expect(issueInviteCode).toHaveBeenCalledTimes(1)
  })

  it('closes on a click outside the box, but not on one inside it', async () => {
    issueInviteCode.mockResolvedValue({ code: 'c', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Únete a la mesa' })
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({ left: 100, right: 400, top: 100, bottom: 500 } as DOMRect)
    fireEvent.click(dialog, { clientX: 200, clientY: 200 })
    expect(dialog).toHaveAttribute('open')
    fireEvent.click(within(dialog).getByText('Escanéalo con el móvil. Vale durante 10 minutos.'))
    expect(dialog).toHaveAttribute('open')
    fireEvent.click(dialog, { clientX: 20, clientY: 20 })
    expect(dialog).not.toHaveAttribute('open')
  })

  it('shows the expired state and closes the dialog when the code runs out, then renews', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    issueInviteCode.mockResolvedValue({ code: 'c', expiresAt: new Date(Date.now() + 3_000).toISOString() })
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Únete a la mesa' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000)
    })
    expect(screen.getByText(/ha caducado/i)).toBeInTheDocument()
    expect(dialog).not.toHaveAttribute('open')
    expect(screen.queryByRole('button', { name: 'Mostrar QR' })).not.toBeInTheDocument()
    issueInviteCode.mockResolvedValue({ code: 'd', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    await userEvent.click(screen.getByRole('button', { name: 'Generar un código nuevo' }))
    expect(issueInviteCode).toHaveBeenCalledTimes(2)
    expect(await screen.findByText('Invitación activa')).toBeInTheDocument()
  })

  it('shows an in-voice error when the code cannot be issued', async () => {
    const { ApiError } = await import('../api/client')
    failWith = new ApiError(403, 'FORBIDDEN')
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    expect(await screen.findByText(/no tiene permiso/i)).toBeInTheDocument()
  })

  it('reveals the code for a manual copy when the clipboard is unavailable', async () => {
    issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Únete a la mesa' })
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'))
    await user.click(within(dialog).getByRole('button', { name: 'Copiar código' }))
    expect(await within(dialog).findByRole('textbox', { name: 'Código de invitación' })).toHaveValue('secret-code')
  })

  describe('on a laptop', () => {
    beforeEach(() => vi.unstubAllGlobals()) // the test setup's matchMedia is a laptop

    it('shows the QR in the card instead of opening a window, and copies the code from there', async () => {
      issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
      const user = userEvent.setup()
      const { container } = setup()
      await user.click(screen.getByRole('button', { name: /generar código de invitación/i }))
      const inline = await vi.waitFor(() => {
        const el = container.querySelector<HTMLElement>('.qr-inline')
        if (!el) throw new Error('no inline QR yet')
        return el
      })
      expect(await within(inline).findByAltText(/código qr/i)).toBeInTheDocument()
      expect(within(inline).getByText('Escanéalo con el móvil')).toBeInTheDocument()
      expect(within(inline).getByText('Vale durante 10 minutos.')).toBeInTheDocument()
      expect(container.querySelector('.qr-dialog')).not.toHaveAttribute('open')
      await user.click(within(inline).getByRole('button', { name: 'Copiar código' }))
      expect(await within(inline).findByRole('status')).toHaveTextContent('Código copiado')
      expect(await navigator.clipboard.readText()).toBe('secret-code')
    })

    it('drops the QR when the code runs out, and offers a new one', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
      const { container } = setup()
      fireEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
      await vi.waitFor(() => expect(container.querySelector('.qr-inline')).not.toBeNull())
      await act(() => vi.advanceTimersByTimeAsync(600_000))
      expect(container.querySelector('.qr-inline')).toBeNull()
      expect(screen.getByRole('button', { name: 'Generar un código nuevo' })).toBeInTheDocument()
    })
  })
})
