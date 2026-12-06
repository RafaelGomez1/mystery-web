import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { InvestigationState } from '../api/client'
import { renderRoute } from '../test/render'
import { CaseView } from './CaseView'

const state = (stage: object): InvestigationState =>
  ({ id: 'inv-1', caseId: 'c', status: 'ONGOING', currentStage: { id: 's', number: 2, title: 'El andén', totalStages: 4, hints: [], ...stage } }) as unknown as InvestigationState

describe('CaseView', () => {
  it('shows a loading message while there is no stage', () => {
    renderRoute(<CaseView investigationId="inv-1" failed={false} onRetry={() => undefined} />)
    expect(screen.getByText('Cargando la etapa…')).toBeInTheDocument()
  })

  it('offers a retry when the stage failed to load', async () => {
    const onRetry = vi.fn()
    renderRoute(<CaseView investigationId="inv-1" failed onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se ha podido leer la etapa.')
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('shows the question, the stage number and that no hint is revealed yet', () => {
    renderRoute(
      <CaseView investigationId="inv-1" failed={false} onRetry={() => undefined} state={state({ challenge: { type: 'question', text: '¿Quién?' }, hints: [{ id: 'h', number: 1, text: 'Oculta', revealed: false }] })} />,
    )
    expect(screen.getByRole('heading', { name: 'El andén' })).toBeInTheDocument()
    expect(screen.getByText('¿Quién?')).toBeInTheDocument()
    expect(screen.getByText('Todavía no se ha revelado ninguna pista.')).toBeInTheDocument()
    expect(screen.queryByText('Oculta')).not.toBeInTheDocument()
  })

  it('lists only revealed hints, in order, and uses the final prompt when the challenge has no text', () => {
    renderRoute(
      <CaseView
        investigationId="inv-1"
        failed={false}
        onRetry={() => undefined}
        state={state({
          challenge: { type: 'accusation' },
          hints: [
            { id: 'h1', number: 1, text: 'Primera', revealed: true },
            { id: 'h2', number: 2, text: 'Segunda', revealed: false },
          ],
        })}
      />,
    )
    expect(screen.getByText('¿Quién fue?')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('Primera')).toBeInTheDocument()
  })
})
