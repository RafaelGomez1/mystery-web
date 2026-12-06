import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { CurrentStage } from '../api/client'
import { renderRoute } from '../test/render'
import { StageBand } from './StageBand'

const stage = (over: object = {}) =>
  ({
    id: 's',
    number: 2,
    title: 'El andén',
    totalStages: 4,
    challenge: { type: 'question', text: '¿Quién?' },
    hints: [
      { id: 'a', number: 1, text: 'x', revealed: true },
      { id: 'b', number: 2, text: 'y', revealed: false },
    ],
    ...over,
  }) as unknown as CurrentStage

describe('StageBand', () => {
  it('shows stage number, title, question, hint progress and detectives', () => {
    renderRoute(<StageBand stage={stage()} stageFailed={false} stream="open" detectives={1} />)
    expect(screen.getByText('Etapa 2 de 4')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'El andén' })).toBeInTheDocument()
    expect(screen.getByText('¿Quién?')).toBeInTheDocument()
    expect(screen.getByText('Pistas: 1 de 2')).toBeInTheDocument()
    expect(screen.getByText('1 detective dentro')).toBeInTheDocument()
  })

  it('shows loading before the stage is known, and no detective badge until counted', () => {
    renderRoute(<StageBand stageFailed={false} stream="connecting" />)
    expect(screen.getByText('Cargando la etapa…')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Detectives en la investigación/)).not.toBeInTheDocument()
  })

  it('reports a stage read error', () => {
    renderRoute(<StageBand stageFailed stream="open" />)
    expect(screen.getByText('No se ha podido leer la etapa.')).toBeInTheDocument()
  })

  it('asks "who did it" for a final stage without a question, and hides hints when there are none', () => {
    renderRoute(<StageBand stage={stage({ challenge: { type: 'accusation' }, hints: [] })} stageFailed={false} stream="open" />)
    expect(screen.getByText('¿Quién fue?')).toBeInTheDocument()
    expect(screen.queryByText(/Pistas:/)).not.toBeInTheDocument()
  })

  it('replaces the stage with the closing text, and drops hints but keeps the nav', () => {
    renderRoute(<StageBand stage={stage()} stageFailed={false} stream="open" closing={{ text: 'Habéis resuelto el caso.' }} nav={<span>nav</span>} />)
    expect(screen.getByText('Habéis resuelto el caso.')).toHaveClass('band__prompt--closing')
    expect(screen.queryByText('Etapa 2 de 4')).not.toBeInTheDocument()
    expect(screen.queryByText(/Pistas:/)).not.toBeInTheDocument()
    expect(screen.getByText('nav')).toBeInTheDocument()
  })
})
