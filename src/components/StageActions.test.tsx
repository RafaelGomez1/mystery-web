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
const startAccusation = vi.fn()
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
      startAccusation: (...a: unknown[]) => startAccusation(...a),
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

const ALL = ['investigations:reveal-hint', 'investigations:reveal-solution', 'investigations:unlock-next-stage', 'investigations:start-accusation']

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

  it('offers no reveal at all and keeps only what the room saw, collapsed until asked', async () => {
    scopes = ALL
    const { container } = accusing(stage({ solutionRevealed: true, solution: 'Fue el jardinero' }))
    expect(screen.queryByRole('button', { name: /revelar|desbloquear|iniciar/i })).not.toBeInTheDocument()
    expect(screen.queryByText('Sin revelar')).not.toBeInTheDocument()
    expect(screen.queryByText('Segunda')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lo revelado' })).toBeInTheDocument()
    const list = screen.getByRole('list')
    expect(within(list).getByText(/Primera/)).toBeInTheDocument()
    expect(within(list).getByText(/Fue el jardinero/)).toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: 'Ver todo' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Ver menos' })).toHaveAttribute('aria-expanded', 'true')
    expect(container.querySelector('.revealed')).toHaveClass('is-open')
  })

  it('renders nothing when nothing was revealed', () => {
    const { container } = accusing(stage({ hints: [{ id: 'h1', number: 1, text: 'x', revealed: false }] } as never))
    expect(container).toBeEmptyDOMElement()
  })
})

describe('StageActions', () => {
  beforeEach(() => {
    revealHint.mockReset().mockResolvedValue(undefined)
    revealSolution.mockReset().mockResolvedValue(undefined)
    unlockNextStage.mockReset().mockResolvedValue(undefined)
    startAccusation.mockReset().mockResolvedValue(undefined)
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
    await userEvent.click(screen.getByRole('button', { name: 'Destapar la solución' }))
    const dialog = await screen.findByRole('dialog')
    expect(revealSolution).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Destapar la solución' }))
    expect(revealSolution).toHaveBeenCalledWith('access', 'inv', 's2')
  })

  it('keeps unlock disabled while the stage is live, and enables it once the solution is revealed', () => {
    const revealedHints = [{ id: 'h1', number: 1, text: 'Primera', revealed: true }]
    const { unmount } = setup(stage({ hints: revealedHints }))
    expect(screen.getByRole('heading', { name: '¿Lo tiene la patrulla?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Destapar la solución' })).toBeEnabled()
    const locked = screen.getByRole('button', { name: /pasar a la siguiente etapa/i })
    expect(locked).toBeDisabled()
    expect(locked).toHaveAccessibleDescription('Primero, la solución.')
    expect(screen.getByText('1 de 1 pistas reveladas · solución sellada')).toBeInTheDocument()
    unmount()
    setup(stage({ hints: revealedHints, solutionRevealed: true, solution: 'Fue el jefe' }))
    expect(screen.getByRole('heading', { name: 'Etapa resuelta' })).toBeInTheDocument()
    expect(screen.getByText('Fue el jefe')).toBeInTheDocument()
    expect(screen.getByText('Solución en el tablero. Etapa 3 cuando la patrulla diga.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /pasar a la siguiente etapa/i })).toBeEnabled()
  })

  it('marks hints after the next one as waiting their turn', () => {
    setup(stage())
    expect(screen.getByText('Después de la pista 2')).toBeInTheDocument()
    expect(screen.getAllByText('Visible en el tablero').length).toBe(1)
  })

  it('says there are no hints when the stage has none', () => {
    setup(stage({ hints: [] }))
    expect(screen.getByText('Sin pistas · solución sellada')).toBeInTheDocument()
  })

  describe('on the last stage', () => {
    const last = () => stage({ number: 7, isLastStage: true, solutionRevealed: true, hints: [] })

    it('offers to start the accusation instead of unlocking', () => {
      setup(last())
      expect(screen.queryByRole('button', { name: /pasar a la siguiente etapa/i })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Hora de acusar' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Iniciar acusación' })).toBeEnabled()
    })

    it('has no solution card, only hints', () => {
      setup(stage({ number: 7, isLastStage: true, solutionRevealed: false, hints: [{ id: 'h1', number: 1, text: '', revealed: false }] }))
      expect(screen.queryByRole('button', { name: /solución/i })).not.toBeInTheDocument()
      expect(screen.queryByText('Solución')).not.toBeInTheDocument()
      expect(screen.getByText('0 de 1 pistas reveladas')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Iniciar acusación' })).toBeEnabled()
    })

    it('says there are no hints without mentioning a solution', () => {
      setup(last())
      expect(screen.getByText('Sin pistas')).toBeInTheDocument()
    })

    it('puts the yellow card after the hints', () => {
      setup(stage({ number: 7, isLastStage: true, hints: [{ id: 'h1', number: 1, text: '', revealed: false }] }))
      const file = screen.getByRole('heading', { name: /Pista 1/ })
      const card = screen.getByRole('heading', { name: 'Hora de acusar' })
      expect(file.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('starts the accusation with the Lead token and reads the state again', async () => {
      const client = new QueryClient()
      const spy = vi.spyOn(client, 'invalidateQueries')
      render(
        <QueryClientProvider client={client}>
          <StageActions investigationId="inv" stage={last()} />
        </QueryClientProvider>,
      )
      await userEvent.click(screen.getByRole('button', { name: 'Iniciar acusación' }))
      await vi.waitFor(() => expect(startAccusation).toHaveBeenCalledWith('access', 'inv'))
      await vi.waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv'] }))
      expect(spy).not.toHaveBeenCalledWith({ queryKey: ['evidences', 'inv'] })
    })

    it('shows the pending label while the call is in flight', async () => {
      startAccusation.mockReturnValue(new Promise(() => undefined))
      setup(last())
      await userEvent.click(screen.getByRole('button', { name: 'Iniciar acusación' }))
      expect(await screen.findByRole('button', { name: 'Trayendo a los sospechosos…' })).toBeDisabled()
    })

    it('names the problem when the start is rejected', async () => {
      const { ApiError } = await import('../api/client')
      startAccusation.mockRejectedValue(new ApiError(409, 'STAGE_NOT_FINAL'))
      setup(last())
      await userEvent.click(screen.getByRole('button', { name: 'Iniciar acusación' }))
      expect(await screen.findByText('La acusación no ha empezado')).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent('Aún no hay pruebas para acusar')
    })

    it('is disabled with its reason when the token cannot start the accusation', () => {
      scopes = ALL.filter((s) => s !== 'investigations:start-accusation')
      setup(last())
      const button = screen.getByRole('button', { name: 'Iniciar acusación' })
      expect(button).toBeDisabled()
      expect(button).toHaveAccessibleDescription('Tu cuenta no puede iniciar la acusación.')
    })
  })

  it('disables actions the token has no scope for and says why', () => {
    scopes = []
    setup(stage())
    expect(screen.getByRole('button', { name: 'Revelar pista 2' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Destapar la solución' })).toBeDisabled()
    expect(screen.getAllByText(/no tienes rango/i).length).toBeGreaterThan(0)
  })

  it('shows the cause when an action fails', async () => {
    const { ApiError } = await import('../api/client')
    revealHint.mockImplementation(() => Promise.reject(new ApiError(409, 'HINT_OUT_OF_ORDER')))
    setup(stage())
    await userEvent.click(screen.getByRole('button', { name: 'Revelar pista 2' }))
    expect(await screen.findByText(/primero la anterior/i)).toBeInTheDocument()
  })

  it('refreshes the stage after the action (stale clicks fix themselves)', async () => {
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    render(
      <QueryClientProvider client={client}>
        <StageActions investigationId="inv" stage={stage({ solutionRevealed: true, hints: [] })} />
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: /pasar a la siguiente etapa/i }))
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
