import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { es } from '../i18n/es'
import { AccusePanel } from './AccusePanel'

const m = vi.hoisted(() => ({ searchCharacters: vi.fn(), solve: vi.fn(), startAccusation: vi.fn() }))
let scopes: string[] = []

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return { ...mod, api: { ...mod.api, ...m } }
})
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u' }),
}))
vi.mock('../auth/useScopes', () => ({ useScopes: () => ({ can: (s: string) => scopes.includes(s) }) }))

const generic = (es as unknown as { errors: Record<string, string> }).errors.generic
const wrap = (ui: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  return { invalidate, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) }
}
const panel = (over: Partial<React.ComponentProps<typeof AccusePanel>> = {}) =>
  wrap(<AccusePanel investigationId="inv" caseId="case" started attemptsLeft={3} accused={[]} {...over} />)

beforeEach(() => {
  for (const fn of Object.values(m)) fn.mockReset()
  scopes = ['investigations:solve', 'investigations:start-accusation']
  m.solve.mockResolvedValue(undefined)
  m.startAccusation.mockResolvedValue(undefined)
  m.searchCharacters.mockResolvedValue([
    { id: 'c1', name: 'Elvira', imageUrl: 'http://img/e.png' },
    { id: 'c2', name: 'Ramón', imageUrl: 'http://img/r.png' },
  ])
})

describe('AccusePanel before the accusation starts', () => {
  it('offers only the start button: no portraits and no accuse action', () => {
    panel({ started: false })
    expect(screen.getByRole('button', { name: 'Iniciar acusación' })).toBeEnabled()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /acusar a|elige a un sospechoso/i })).not.toBeInTheDocument()
    expect(m.searchCharacters).not.toHaveBeenCalled()
  })

  it('starts the accusation with the Lead token and reads the state again', async () => {
    const { invalidate } = panel({ started: false })
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar acusación' }))
    await waitFor(() => expect(m.startAccusation).toHaveBeenCalledWith('access', 'inv'))
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv'] }))
  })

  it('shows the pending label while the call is in flight', async () => {
    m.startAccusation.mockReturnValue(new Promise(() => undefined))
    panel({ started: false })
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar acusación' }))
    expect(await screen.findByRole('button', { name: 'Abriendo la acusación…' })).toBeDisabled()
  })

  it('names the problem when the start is rejected', async () => {
    m.startAccusation.mockRejectedValue(new ApiError(409, 'STAGE_NOT_FINAL'))
    panel({ started: false })
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar acusación' }))
    expect(await screen.findByText('No se ha podido iniciar la acusación')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Aún no estáis en la última etapa')
  })

  it('is disabled with its reason when the token cannot start the accusation', () => {
    scopes = ['investigations:solve']
    panel({ started: false })
    const button = screen.getByRole('button', { name: 'Iniciar acusación' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription('Tu cuenta no puede iniciar la acusación.')
  })
})

describe('AccusePanel once started', () => {
  it('shows the portraits as the only input and the attempts left', async () => {
    panel({ attemptsLeft: 2 })
    expect(await screen.findByRole('radio', { name: 'Elvira' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Ramón' })).toBeInTheDocument()
    expect(screen.getAllByText('Quedan 2 intentos').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Iniciar acusación' })).not.toBeInTheDocument()
  })

  it('locks a character as soon as it is sent, before the state lists it, and never sends it twice', async () => {
    panel()
    await userEvent.click(await screen.findByRole('radio', { name: 'Ramón' }))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Ramón' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, acusar' }))
    await waitFor(() => expect(m.solve).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Ramón' })).toBeDisabled())
    expect(screen.getByRole('radio', { name: 'Elvira' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Elige a un sospechoso' })).toBeDisabled()
  })

  it('drops a pick that was ruled out in the meantime', async () => {
    const view = panel()
    await userEvent.click(await screen.findByRole('radio', { name: 'Ramón' }))
    expect(screen.getByRole('button', { name: 'Acusar a Ramón' })).toBeEnabled()
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <AccusePanel investigationId="inv" caseId="case" started attemptsLeft={2} accused={['c2']} />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('button', { name: 'Elige a un sospechoso' })).toBeDisabled()
  })

  it('needs a suspect and a confirmation, then accuses', async () => {
    const { invalidate } = panel()
    expect(screen.getByRole('button', { name: 'Elige a un sospechoso' })).toBeDisabled()
    await userEvent.click(await screen.findByRole('radio', { name: 'Ramón' }))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Ramón' }))
    expect(m.solve).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: '¿Acusar a Ramón?' })).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, acusar' }))
    await waitFor(() => expect(m.solve).toHaveBeenCalledWith('access', 'inv', 'c2'))
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv'] }))
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Ramón' })).not.toBeChecked())
  })

  it('cancel in the dialog does not accuse', async () => {
    panel()
    await userEvent.click(await screen.findByRole('radio', { name: 'Elvira' }))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(m.solve).not.toHaveBeenCalled()
  })

  it('rules out a wrongly accused portrait: it cannot be picked again', async () => {
    panel({ accused: ['c1'], attemptsLeft: 2 })
    const out = await screen.findByRole('radio', { name: 'Elvira, inocente' })
    expect(out).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Ramón' })).toBeEnabled()
  })

  it('announces the wrong accusation for the portrait just ruled out', async () => {
    panel({ accused: ['c1'], freshId: 'c1', attemptsLeft: 2 })
    expect(await screen.findByText('Elvira es inocente.')).toBeInTheDocument()
  })

  it('shows a characters error with retry', async () => {
    m.searchCharacters.mockRejectedValueOnce(new ApiError(500, 'x')).mockResolvedValue([])
    panel({ attemptsLeft: 1 })
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('reports a failed accusation and reads the state again', async () => {
    m.solve.mockRejectedValue(new ApiError(500, 'x'))
    const { invalidate } = panel()
    await userEvent.click(await screen.findByRole('radio', { name: 'Elvira' }))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, acusar' }))
    expect(await screen.findByText('No se ha podido enviar la acusación')).toBeInTheDocument()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['investigation', 'inv'] })
  })

  it('explains a missing scope and keeps the accuse button off', async () => {
    scopes = []
    panel()
    await userEvent.click(await screen.findByRole('radio', { name: 'Elvira' }))
    expect(screen.getByRole('button', { name: 'Acusar a Elvira' })).toBeDisabled()
    expect(screen.getByText('Tu cuenta no puede acusar.')).toBeInTheDocument()
  })

  it('shows the sending label while the accusation is in flight', async () => {
    m.solve.mockReturnValue(new Promise(() => undefined))
    panel()
    await userEvent.click(await screen.findByRole('radio', { name: 'Elvira' }))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, acusar' }))
    expect(await screen.findByRole('button', { name: 'Enviando la acusación…' })).toBeDisabled()
  })
})
