import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AbandonButton } from './AbandonButton'
import { AccusePanel } from './AccusePanel'
import { PhoneFeed } from './PhoneFeed'

const solve = vi.fn()
const abandon = vi.fn()
let scopes: string[] = []
let left = 3

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return {
    ...mod,
    api: {
      ...mod.api,
      searchCharacters: async () => [
        { id: 'c1', name: 'Elvira', imageUrl: 'x' },
        { id: 'c2', name: 'Ramón', imageUrl: 'y' },
      ],
      searchPhone: async () => ({
        entries: [
          { type: 'message', number: 1, phoneEventId: 'a', receivedAt: '2026-01-01T10:00:00Z', sender: { type: 'unknown', label: 'Anónimo' }, content: { type: 'text', text: 'Mira en la taquilla' } },
          { type: 'call', number: 2, phoneEventId: 'b', receivedAt: '2026-01-01T10:05:00Z', caller: { type: 'known', characterId: 'c2', name: 'Ramón' }, recording: 'k', audioUrl: 'http://a/b.mp3' },
        ],
      }),
      findInvestigation: async () => ({ status: 'ONGOING', accusationAttemptsLeft: left }),
      solve: (...a: unknown[]) => solve(...a),
      abandon: (...a: unknown[]) => abandon(...a),
    },
  }
})
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u' }),
}))
vi.mock('../auth/useScopes', async (orig) => {
  const mod = await orig<typeof import('../auth/useScopes')>()
  return { ...mod, useScopes: () => ({ can: (s: string) => scopes.includes(s) }) }
})

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)
const dialogButton = (name: string) => within(screen.getByRole('dialog', { hidden: true })).getByRole('button', { name, hidden: true })

beforeEach(() => {
  solve.mockReset().mockResolvedValue(undefined)
  abandon.mockReset().mockResolvedValue(undefined)
  scopes = ['investigations:solve', 'investigations:abandon']
  left = 3
})

describe('AccusePanel', () => {
  it('needs a suspect and a confirmation, then reports a wrong attempt', async () => {
    left = 2
    wrap(<AccusePanel investigationId="inv" caseId="case" attemptsLeft={3} />)
    expect(screen.getByRole('button', { name: 'Elige a un sospechoso' })).toBeDisabled()
    await userEvent.click(await screen.findByLabelText(/Ramón/))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Ramón' }))
    expect(solve).not.toHaveBeenCalled()
    await userEvent.click(dialogButton('Sí, acusar'))
    await waitFor(() => expect(solve).toHaveBeenCalledWith('access', 'inv', 'c2'))
    expect(await screen.findByText(/Ramón no es el culpable/)).toBeInTheDocument()
  })

  it('is disabled without the scope', async () => {
    scopes = []
    wrap(<AccusePanel investigationId="inv" caseId="case" attemptsLeft={3} />)
    await userEvent.click(await screen.findByLabelText(/Elvira/))
    expect(screen.getByRole('button', { name: 'Acusar a Elvira' })).toBeDisabled()
  })
})

describe('AbandonButton', () => {
  it('confirms before abandoning', async () => {
    wrap(<AbandonButton investigationId="inv" />)
    await userEvent.click(screen.getByRole('button', { name: 'Abandonar la investigación' }))
    expect(abandon).not.toHaveBeenCalled()
    await userEvent.click(dialogButton('Abandonar'))
    await waitFor(() => expect(abandon).toHaveBeenCalledWith('access', 'inv'))
  })
})

describe('PhoneFeed', () => {
  it('lists messages and calls, newest first, with audio for calls', async () => {
    wrap(<PhoneFeed investigationId="inv" />)
    expect(await screen.findByText('Mira en la taquilla')).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Llamada de Ramón')
    expect(screen.getByLabelText('Grabación de la llamada de Ramón')).toBeInTheDocument()
  })
})
