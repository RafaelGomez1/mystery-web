import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberResponse } from '../api/client'
import { Briefing } from './Briefing'
import { briefingStore } from './briefingStore'

const issueInviteCode = vi.fn()

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return { ...mod, api: { ...mod.api, issueInviteCode: (...a: unknown[]) => issueInviteCode(...a) } }
})
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }) }),
}))
vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:image/png;base64,AAAA' } }))

const member = (id: string, role: MemberResponse['role'], name?: string): MemberResponse => ({
  id,
  investigationId: 'inv-1',
  role,
  name,
  registeredAt: '2026-12-11T19:02:00Z',
})

type Over = Partial<{ displayCode: string; members: MemberResponse[]; first: boolean; onClose: () => void }>

function setup(over: Over = {}) {
  const onClose = over.onClose ?? vi.fn()
  const props = { investigationId: 'inv-1', displayCode: 'ABCD2345', members: [], first: true, ...over, onClose }
  const client = new QueryClient()
  const view = render(
    <QueryClientProvider client={client}>
      <Briefing {...props} />
    </QueryClientProvider>,
  )
  const rerender = (next: Over) =>
    view.rerender(
      <QueryClientProvider client={client}>
        <Briefing {...props} {...next} />
      </QueryClientProvider>,
    )
  return { onClose, rerender }
}

/** The QR opens in its own window only on a phone (on a laptop it sits in the step); the test setup is a laptop. */
const asPhone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q }))

const dialog = () => screen.getByRole('dialog', { name: 'Instrucciones de servicio' })
const next = () => userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
async function goTo(step: number) {
  for (let i = 1; i < step; i++) await next()
}

describe('briefingStore', () => {
  afterEach(() => vi.restoreAllMocks())

  it('remembers that this browser has seen the briefing', () => {
    expect(briefingStore.seen()).toBe(false)
    briefingStore.markSeen()
    expect(briefingStore.seen()).toBe(true)
  })

  it('treats unreadable storage as seen, so the briefing never nags, and ignores a failed write', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(briefingStore.seen()).toBe(true)
    expect(() => briefingStore.markSeen()).not.toThrow()
  })
})

describe('Briefing', () => {
  beforeEach(() => issueInviteCode.mockReset())
  afterEach(() => vi.unstubAllGlobals())

  it('opens as a modal on the first step, with skip and no way back', () => {
    setup()
    expect(dialog()).toHaveAttribute('open')
    expect(within(dialog()).getByRole('heading', { level: 2, name: 'El caso es tuyo' })).toBeInTheDocument()
    expect(screen.getByText('1 de 5')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Atrás' })).not.toBeInTheDocument()
    expect(screen.getByText('El tablero')).toBeInTheDocument()
    expect(screen.getByText('Los detectives')).toBeInTheDocument()
  })

  it('steps forward and back, moving focus to each step heading', async () => {
    setup()
    await next()
    const heading = screen.getByRole('heading', { level: 2, name: 'El tablero' })
    expect(heading).toHaveFocus()
    expect(screen.getByText('2 de 5')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(screen.getByRole('heading', { level: 2, name: 'El caso es tuyo' })).toHaveFocus()
  })

  it('shows the display code split in two on a named ticket, where to type it, and a waiting lamp', async () => {
    setup()
    await goTo(2)
    expect(screen.getByRole('region', { name: 'Código del tablero' })).toHaveTextContent('Válido para una pantalla')
    expect(screen.getByText('ABCD')).toBeInTheDocument()
    expect(screen.getByText('2345')).toBeInTheDocument()
    expect(screen.getByText(/\/display\/join$/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Esperando señal del tablero…')
  })

  it('lights the lamp and drops the code once the room screen joins', async () => {
    const { rerender } = setup()
    await goTo(2)
    rerender({ members: [member('d', 'DISPLAY')] })
    expect(screen.getByRole('status')).toHaveTextContent('Tablero conectado')
    expect(screen.queryByText('ABCD')).not.toBeInTheDocument()
  })

  it('says where to find the code when this browser does not hold it', async () => {
    setup({ displayCode: undefined })
    await goTo(2)
    expect(screen.getByText('El código no está en este aparato')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('invites from the detectives step and counts who joins, without naming them', async () => {
    asPhone()
    issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    const { rerender } = setup({ members: [member('l', 'LEAD'), member('a', 'DETECTIVE', 'Zorro Veloz')] })
    await goTo(3)
    expect(screen.getByText('Vale 10 minutos. Lo escanean con el móvil.')).toBeInTheDocument()
    const joined = screen.getByRole('region', { name: /han entrado/i })
    expect(within(joined).getByRole('status')).toHaveTextContent('Han entrado: 1')
    expect(joined.querySelector('.joined__n')).not.toHaveClass('is-bump')
    rerender({ members: [member('l', 'LEAD'), member('a', 'DETECTIVE', 'Zorro Veloz'), member('b', 'DETECTIVE', 'Lince Astuto')] })
    expect(within(joined).getByRole('status')).toHaveTextContent('Han entrado: 2')
    // the count bumps when someone joins; the lead is not counted, and no names are shown
    expect(joined.querySelector('.joined__n')).toHaveTextContent('2')
    expect(joined.querySelector('.joined__n')).toHaveClass('is-bump')
    expect(screen.queryByText('Lince Astuto')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /expedir pase/i }))
    expect(await screen.findByRole('dialog', { name: 'Únete a la patrulla' })).toBeInTheDocument()
    expect(issueInviteCode).toHaveBeenCalledWith('access', 'inv-1')
  })

  it('on a phone, closing the QR window returns to the detectives step instead of closing the guide', async () => {
    asPhone()
    issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    const { onClose } = setup()
    await goTo(3)
    await userEvent.click(screen.getByRole('button', { name: /expedir pase/i }))
    const qr = await screen.findByRole('dialog', { name: 'Únete a la patrulla' })
    await userEvent.click(within(qr).getByRole('button', { name: 'Cerrar' }))
    expect(qr).not.toHaveAttribute('open')
    expect(onClose).not.toHaveBeenCalled()
    expect(dialog()).toHaveAttribute('open')
    expect(screen.getByText('3 de 5')).toBeInTheDocument()
  })

  it('on a laptop shows the QR in the step itself, with no window over the guide, and copies the code from there', async () => {
    const user = userEvent.setup()
    issueInviteCode.mockResolvedValue({ code: 'secret-code', expiresAt: new Date(Date.now() + 600_000).toISOString() })
    setup()
    await goTo(3)
    await userEvent.click(screen.getByRole('button', { name: /expedir pase/i }))
    const inline = await waitFor(() => {
      const el = dialog().querySelector<HTMLElement>('.qr-inline')
      if (!el) throw new Error('no inline QR yet')
      return el
    })
    expect(await within(inline).findByAltText(/código qr/i)).toBeInTheDocument()
    expect(dialog().querySelector('.qr-dialog')).not.toHaveAttribute('open')
    expect(within(inline).getByText('Escanéalo con el móvil')).toBeInTheDocument()
    expect(within(inline).getByText('Vale durante 10 minutos.')).toBeInTheDocument()
    await user.click(within(inline).getByRole('button', { name: 'Copiar código' }))
    expect(await navigator.clipboard.readText()).toBe('secret-code')
  })

  it('starts the count at zero', async () => {
    setup()
    await goTo(3)
    expect(screen.getByRole('region', { name: /han entrado/i }).querySelector('.joined__n')).toHaveTextContent('0')
  })

  it('walks through how a stage goes and the accusation, then starts the case', async () => {
    const { onClose } = setup()
    await goTo(4)
    expect(screen.getByRole('heading', { level: 2, name: 'El procedimiento' })).toBeInTheDocument()
    expect(screen.getByText('¿Atascados? Dales una pista')).toBeInTheDocument()
    await next()
    expect(screen.getByRole('heading', { level: 2, name: 'La acusación' })).toBeInTheDocument()
    expect(screen.getByText(/Puedes volver a esta guía/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir diligencias' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('skips from any step', async () => {
    const { onClose } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Saltar' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('reopened from the desk: a close button, no reminder, and "Volver al caso"', async () => {
    const { onClose } = setup({ first: false })
    expect(screen.queryByRole('button', { name: 'Saltar' })).not.toBeInTheDocument()
    await goTo(5)
    expect(screen.queryByText(/Puedes volver a esta guía/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Volver al caso' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar la guía' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('closes on Escape', () => {
    const { onClose } = setup()
    fireEvent(dialog(), new Event('close'))
    expect(onClose).toHaveBeenCalled()
  })
})
