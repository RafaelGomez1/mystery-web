import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InvitePanel } from './InvitePanel'
import { formatCountdown, joinLink } from './inviteUtils'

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
  it('formats the countdown and keeps the code in the URL fragment', () => {
    expect(formatCountdown(600)).toBe('10:00')
    expect(formatCountdown(65)).toBe('1:05')
    const link = joinLink('abc/def')
    expect(link).toContain('/join#code=abc%2Fdef')
    expect(link).not.toContain('?')
  })
})

describe('InvitePanel', () => {
  beforeEach(() => {
    issueInviteCode.mockReset()
    failWith = undefined
  })
  afterEach(() => vi.useRealTimers())

  it('issues a code, shows the QR and the link, and counts down', async () => {
    issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    expect(await screen.findByAltText(/código qr/i)).toBeInTheDocument()
    expect(screen.getByText(/caduca en 10:00|caduca en 9:5\d/i)).toBeInTheDocument()
    expect(screen.queryByText(/join#code=secret-code/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Enlace copiado')
    expect(await navigator.clipboard.readText()).toMatch(/join#code=secret-code/)
    expect(issueInviteCode).toHaveBeenCalledWith('access', 'inv-1')
    expect(screen.getByRole('button', { name: /código nuevo/i })).toBeInTheDocument()
  })

  it('shows the expired state when the countdown ends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    issueInviteCode.mockResolvedValue({ code: 'c', expiresAt: new Date(Date.now() + 3_000).toISOString() })
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    await screen.findByAltText(/código qr/i)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000)
    })
    expect(screen.getByText(/ha caducado/i)).toBeInTheDocument()
    expect(screen.queryByAltText(/código qr/i)).not.toBeInTheDocument()
  })

  it('shows an in-voice error when the code cannot be issued', async () => {
    const { ApiError } = await import('../api/client')
    failWith = new ApiError(403, 'FORBIDDEN')
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    expect(await screen.findByText(/no tiene permiso/i)).toBeInTheDocument()
  })

  it('reveals the link for a manual copy when the clipboard is unavailable', async () => {
    issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    await screen.findByAltText(/código qr/i)
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'))
    await user.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    expect(await screen.findByRole('textbox', { name: 'Enlace de invitación' })).toHaveValue(joinLink('secret-code'))
  })

  it('regenerates the code from the icon button', async () => {
    issueInviteCode.mockResolvedValue({ code: 'a', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    setup()
    await userEvent.click(screen.getByRole('button', { name: /generar código de invitación/i }))
    await screen.findByAltText(/código qr/i)
    await userEvent.click(screen.getByRole('button', { name: 'Generar un código nuevo' }))
    expect(issueInviteCode).toHaveBeenCalledTimes(2)
  })
})
