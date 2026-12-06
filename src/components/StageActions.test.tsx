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
    const third = screen.getByRole('button', { name: 'Revelar pista 3' })
    expect(third).toBeDisabled()
    expect(third).toHaveAccessibleDescription(/antes, revela la pista 2/i)
    // unrevealed hint text is visible to the Lead
    expect(screen.getByText('Tercera')).toBeInTheDocument()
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

  it('keeps unlock disabled until the solution is revealed, and on the last stage', () => {
    const { unmount } = setup(stage())
    expect(screen.getByRole('button', { name: /desbloquear la siguiente etapa/i })).toBeDisabled()
    expect(screen.getByText(/revela antes la solución/i)).toBeInTheDocument()
    unmount()
    setup(stage({ solutionRevealed: true, solution: 'Fue el jefe' }))
    expect(screen.getByText('Fue el jefe')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /desbloquear la siguiente etapa/i })).toBeEnabled()
  })

  it('disables the last stage unlock with a reason', () => {
    setup(stage({ number: 7, solutionRevealed: true, hints: [] }))
    expect(screen.getByRole('button', { name: /desbloquear la siguiente etapa/i })).toBeDisabled()
    expect(screen.getByText(/última etapa/i)).toBeInTheDocument()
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
        <StageActions investigationId="inv" stage={stage({ solutionRevealed: true })} />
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
