import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentStage } from '../api/client'
import { permissionsOf } from '../auth/useScopes'
import { StageActions } from './StageActions'

const revealHint = vi.fn()
const revealSolution = vi.fn()
const unlockNextStage = vi.fn()
let scopes: string[] = []

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return {
    ...mod,
    api: {
      ...mod.api,
      revealHint: (...a: unknown[]) => revealHint(...a),
      revealSolution: (...a: unknown[]) => revealSolution(...a),
      unlockNextStage: (...a: unknown[]) => unlockNextStage(...a),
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

const ALL = ['investigations:reveal-hint', 'investigations:reveal-solution', 'investigations:unlock-next-stage']

function stage(over: Partial<CurrentStage> = {}): CurrentStage {
  return {
    id: 's2',
    number: 2,
    title: 'El andén vacío',
    totalStages: 7,
    challenge: { type: 'question', text: '¿Quién?' },
    hints: [
      { id: 'h1', number: 1, text: 'Primera', revealed: true },
      { id: 'h2', number: 2, text: 'Segunda', revealed: false },
      { id: 'h3', number: 3, text: 'Tercera', revealed: false },
    ],
    solutionRevealed: false,
    ...over,
  } as CurrentStage
}

function setup(s: CurrentStage) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <StageActions investigationId="inv" stage={s} />
    </QueryClientProvider>,
  )
}

describe('StageActions during the accusation', () => {
  const accusing = (s: CurrentStage) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <StageActions investigationId="inv" stage={s} accusing />
      </QueryClientProvider>,
    )

  it('offers no reveal at all and keeps only what the room saw, collapsed', () => {
    scopes = ALL
    const { container } = accusing(stage({ solutionRevealed: true, solution: 'Fue el jardinero' }))
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByText('Sin revelar')).not.toBeInTheDocument()
    expect(screen.queryByText('Segunda')).not.toBeInTheDocument()
    expect(screen.getByText('Lo revelado')).toBeInTheDocument()
    const details = container.querySelector('details') as HTMLDetailsElement
    expect(details.open).toBe(false)
    expect(within(details).getByText('Primera')).toBeInTheDocument()
    expect(within(details).getByText('Fue el jardinero')).toBeInTheDocument()
  })

  it('says so when nothing was revealed', () => {
    accusing(stage({ hints: [{ id: 'h1', number: 1, text: 'x', revealed: false }] } as never))
    expect(screen.getByText('Todavía no se ha revelado nada en esta etapa.')).toBeInTheDocument()
  })
})

describe('StageActions', () => {
  beforeEach(() => {
    revealHint.mockReset().mockResolvedValue(undefined)
    revealSolution.mockReset().mockResolvedValue(undefined)
    unlockNextStage.mockReset().mockResolvedValue(undefined)
    scopes = ALL
  })

  it('lets the Lead reveal only the next hint, in order', async () => {
    setup(stage())
    expect(screen.getByRole('button', { name: 'Revelar pista 2' })).toBeEnabled()
    // Only the next hint has a button; later hints cannot be revealed out of order.
    expect(screen.queryByRole('button', { name: 'Revelar pista 3' })).not.toBeInTheDocument()
    // The Lead plays too: an unrevealed hint is only a numbered seal, its text is not even in the page.
    expect(screen.queryByText('Segunda')).not.toBeInTheDocument()
    expect(screen.queryByText('Tercera')).not.toBeInTheDocument()
    expect(screen.getByText('Primera')).toBeInTheDocument()
    expect(screen.getAllByText('Sin revelar').length).toBeGreaterThan(1)
    await userEvent.click(screen.getByRole('button', { name: 'Revelar pista 2' }))
    expect(revealHint).toHaveBeenCalledWith('access', 'inv', 's2', 'h2')
  })

  it('confirms before revealing the solution', async () => {
    setup(stage())
    await userEvent.click(screen.getByRole('button', { name: 'Revelar la solución' }))
    const dialog = await screen.findByRole('dialog')
    expect(revealSolution).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revelar la solución' }))
    expect(revealSolution).toHaveBeenCalledWith('access', 'inv', 's2')
  })

  it('offers the solution once the hints are done, and unlock only after the solution is revealed', () => {
    const revealedHints = [{ id: 'h1', number: 1, text: 'Primera', revealed: true }]
    const { unmount } = setup(stage({ hints: revealedHints }))
    expect(screen.getByRole('heading', { name: /hora de la solución/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Revelar la solución' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /desbloquear la siguiente etapa/i })).not.toBeInTheDocument()
    unmount()
    setup(stage({ hints: revealedHints, solutionRevealed: true, solution: 'Fue el jefe' }))
    expect(screen.getByText('Fue el jefe')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /desbloquear la siguiente etapa/i })).toBeEnabled()
  })

  it('on the last stage points to the accusation instead of unlocking', () => {
    setup(stage({ number: 7, isLastStage: true, solutionRevealed: true, hints: [] }))
    expect(screen.queryByRole('button', { name: /desbloquear la siguiente etapa/i })).not.toBeInTheDocument()
    expect(screen.getByText(/última etapa/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ir a la acusación/i })).toHaveAttribute('href', '#accuse-title')
  })

  it('disables actions the token has no scope for and says why', () => {
    scopes = []
    setup(stage())
    expect(screen.getByRole('button', { name: 'Revelar pista 2' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Revelar la solución' })).toBeDisabled()
    expect(screen.getAllByText(/no tiene permiso/i).length).toBeGreaterThan(0)
  })

  it('shows the cause when an action fails', async () => {
    const { ApiError } = await import('../api/client')
    revealHint.mockImplementation(() => Promise.reject(new ApiError(409, 'HINT_OUT_OF_ORDER')))
    setup(stage())
    await userEvent.click(screen.getByRole('button', { name: 'Revelar pista 2' }))
    expect(await screen.findByText(/no es la siguiente/i)).toBeInTheDocument()
  })

  it('refreshes the stage after the action (stale clicks fix themselves)', async () => {
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    render(
      <QueryClientProvider client={client}>
        <StageActions investigationId="inv" stage={stage({ solutionRevealed: true, hints: [] })} />
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: /desbloquear la siguiente etapa/i }))
    await vi.waitFor(() => expect(unlockNextStage).toHaveBeenCalled())
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['evidences', 'inv'] }))
    expect(spy).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv'] })
  })
})

describe('permissionsOf', () => {
  const token = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=/g, '')}.s`
  it('reads the permissions claim and tolerates bad tokens', () => {
    expect(permissionsOf(token({ permissions: ['cases:search', 'x'] }))).toEqual(['cases:search', 'x'])
    expect(permissionsOf(token({}))).toEqual([])
    expect(permissionsOf('not-a-jwt')).toEqual([])
  })
})
