import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { InvestigationState } from '../api/client'
import { server } from '../test/server'
import { renderRoute } from '../test/render'
import { EvidenceView } from './EvidenceView'

const state = (stage: object): InvestigationState =>
  ({ id: 'inv-1', caseId: 'c', status: 'ONGOING', currentStage: { id: 's', number: 2, title: 'El andén', totalStages: 4, hints: [], ...stage } }) as unknown as InvestigationState

const show = (stage: object, freshHint?: number) => {
  server.use(http.get('*/investigations/inv-1/evidences', () => HttpResponse.json([])))
  renderRoute(<EvidenceView investigationId="inv-1" failed={false} onRetry={() => undefined} state={state(stage)} freshHint={freshHint} />)
}

describe('EvidenceView', () => {
  it('shows a loading message while there is no stage', () => {
    renderRoute(<EvidenceView investigationId="inv-1" failed={false} onRetry={() => undefined} />)
    expect(screen.getByText('Abriendo la etapa…')).toBeInTheDocument()
  })

  it('offers a retry when the stage failed to load', async () => {
    const onRetry = vi.fn()
    renderRoute(<EvidenceView investigationId="inv-1" failed onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se ha podido leer la etapa.')
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('shows the stage label, title and question, and that no hint is revealed yet', () => {
    show({ challenge: { type: 'question', text: '¿Quién?' } })
    expect(screen.getByRole('heading', { level: 1, name: 'El andén' })).toBeInTheDocument()
    expect(screen.getByText('Etapa 2 de 4')).toBeInTheDocument()
    expect(screen.getByText('¿Quién?')).toBeInTheDocument()
    expect(screen.getByText('Ni una pista, de momento.')).toBeInTheDocument()
  })

  it('shows every hint a detective receives, even though the API leaves `revealed` out', () => {
    show({ challenge: { type: 'accusation' }, hints: [{ id: 'h1', number: 1, text: 'Primera' }, { id: 'h2', number: 2, text: 'Segunda' }] })
    expect(screen.getByText('¿Quién fue?')).toBeInTheDocument()
    expect(screen.getByText('Primera')).toBeInTheDocument()
    expect(screen.getByText('Segunda')).toBeInTheDocument()
    expect(screen.getByText('2 pistas reveladas')).toBeInTheDocument()
  })

  it('shows the solution only once the API sends it, with no walkthrough when there is none', () => {
    show({ solutionRevealed: true, solution: 'Fue el revisor' })
    expect(screen.getByRole('heading', { name: 'Solución' })).toBeInTheDocument()
    expect(screen.getByText('Fue el revisor')).toBeInTheDocument()
  })

  it('has no solution card before the reveal', () => {
    show({})
    expect(screen.queryByRole('heading', { name: /Solución/ })).not.toBeInTheDocument()
  })

  it('drops a hint that is explicitly not revealed and marks the fresh one', () => {
    show({ hints: [{ id: 'h1', number: 1, text: 'Primera', revealed: true }, { id: 'h2', number: 2, text: 'Oculta', revealed: false }] }, 1)
    expect(screen.queryByText('Oculta')).not.toBeInTheDocument()
    expect(screen.getByText(/Nueva$/)).toBeInTheDocument()
    expect(screen.getByText('1 pista revelada')).toBeInTheDocument()
  })
})
