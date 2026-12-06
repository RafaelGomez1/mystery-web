import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentStage } from '../api/client'
import { AppHeader } from './AppHeader'
import { ConnectionLamp } from './ConnectionLamp'
import { HintsIndicator } from './HintsIndicator'
import { LeadLayout } from './LeadLayout'
import { StageBar } from './StageBar'
import { StatusPanel } from './StatusPanel'
import * as Icons from './Icons'
import { formatCountdown, joinLink } from './inviteUtils'

const signOut = vi.fn()
let userName: string | undefined = 'Marta'
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ userName, signOut }),
}))

const stage = (over: Record<string, unknown> = {}) =>
  ({ number: 2, totalStages: 5, title: 'El sótano', challenge: { text: 'Corta' }, hints: [], ...over }) as unknown as CurrentStage

function inRouter(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

beforeEach(() => {
  signOut.mockReset()
  userName = 'Marta'
})

describe('AppHeader', () => {
  it('shows the user name, links to /lead and signs out', async () => {
    inRouter(<AppHeader />)
    expect(screen.getByText('Marta')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mystery/ })).toHaveAttribute('href', '/lead')
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('falls back to the default name', () => {
    userName = undefined
    inRouter(<AppHeader />)
    expect(screen.getByText('Líder')).toBeInTheDocument()
  })
})

describe('LeadLayout', () => {
  it('renders skip link, header and the nested route', () => {
    render(
      <MemoryRouter initialEntries={['/x']}>
        <Routes>
          <Route element={<LeadLayout />}>
            <Route path="/x" element={<p>child content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Ir al contenido' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByText('child content')).toBeInTheDocument()
  })
})

describe('ConnectionLamp', () => {
  it.each([
    ['connecting', 'Reconectando…'],
    ['open', 'En directo'],
    ['closed', 'Sin conexión'],
  ] as const)('shows text twin for %s', (state, text) => {
    render(<ConnectionLamp state={state} />)
    expect(screen.getByRole('status')).toHaveTextContent(text)
    expect(screen.getByRole('status')).toHaveClass(`lamp--${state}`)
  })
})

describe('HintsIndicator', () => {
  it('says there are no hints', () => {
    render(<HintsIndicator stage={stage({ hints: undefined })} />)
    expect(screen.getByText('Esta etapa no tiene pistas.')).toBeInTheDocument()
  })

  it('says none revealed yet', () => {
    render(<HintsIndicator stage={stage({ hints: [{ id: 'h1', number: 1, revealed: false }] })} />)
    expect(screen.getByText('0 de 1 reveladas')).toBeInTheDocument()
    expect(screen.getByText('Todavía no se ha revelado ninguna pista.')).toBeInTheDocument()
  })

  it('lists only revealed hints', () => {
    render(
      <HintsIndicator
        stage={stage({
          hints: [
            { id: 'h1', number: 1, revealed: true, text: 'Mira abajo' },
            { id: 'h2', number: 2, revealed: false },
          ],
        })}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Pistas' })).toBeInTheDocument()
    expect(screen.getByText('1 de 2 reveladas')).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('Pista 1')
    expect(items[0]).toHaveTextContent('Mira abajo')
  })
})

describe('StageBar', () => {
  it('shows loading text and default title without a stage', () => {
    inRouter(<StageBar loadingText="Cargando…" stream="connecting" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mesa de investigación')
    expect(screen.getByText('Cargando…')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tus casos' })).toHaveAttribute('href', '/lead')
  })

  it('shows case, stage count, title and short prompt', () => {
    inRouter(<StageBar caseTitle="El caso" stage={stage()} loadingText="x" stream="open" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('El caso')
    expect(screen.getByText('Etapa 2 de 5')).toBeInTheDocument()
    expect(screen.getByText('El sótano')).toBeInTheDocument()
    expect(screen.getByText('Corta')).not.toHaveClass('is-clamped')
    expect(screen.queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('En directo')
  })

  it('uses the final prompt when the challenge has no text', () => {
    inRouter(<StageBar stage={stage({ challenge: {} })} loadingText="x" stream="open" />)
    expect(screen.getByText('¿Quién fue?')).toBeInTheDocument()
    inRouter(<StageBar stage={stage({ challenge: undefined })} loadingText="x" stream="open" />)
    expect(screen.getAllByText('¿Quién fue?')).toHaveLength(2)
  })

  it('expands and collapses a long prompt', async () => {
    const long = 'a'.repeat(120)
    inRouter(<StageBar stage={stage({ challenge: { text: long } })} loadingText="x" stream="closed" />)
    const prompt = screen.getByText(long)
    expect(prompt).toHaveClass('is-clamped')
    const more = screen.getByRole('button', { name: 'Ver más' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(more)
    expect(prompt).not.toHaveClass('is-clamped')
    const less = screen.getByRole('button', { name: 'Ver menos' })
    expect(less).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(less)
    expect(prompt).toHaveClass('is-clamped')
  })
})

describe('StatusPanel', () => {
  it('renders an error as an alert with actions', async () => {
    const retry = vi.fn()
    const other = vi.fn()
    render(
      <StatusPanel
        tone="error"
        title="Fallo"
        text="Detalle"
        actions={[
          { label: 'Reintentar', onClick: retry },
          { label: 'Volver', onClick: other, variant: 'secondary' },
        ]}
      >
        <span>extra</span>
      </StatusPanel>,
    )
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive')
    expect(screen.getByRole('heading', { name: 'Fallo' })).toBeInTheDocument()
    expect(screen.getByText('Detalle')).toBeInTheDocument()
    expect(screen.getByText('extra')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(retry).toHaveBeenCalledOnce()
    expect(other).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Volver' })).toHaveClass('btn--secondary')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toHaveClass('btn--primary')
  })

  it.each(['loading', 'empty'] as const)('renders %s as a polite status without text/actions', (tone) => {
    render(<StatusPanel tone={tone} title="T" />)
    const panel = screen.getByRole('status')
    expect(panel).toHaveAttribute('aria-live', 'polite')
    expect(panel).toHaveClass(`status-panel--${tone}`)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('Icons', () => {
  it('renders every icon as a decorative svg honouring size', () => {
    const entries = Object.entries(Icons).filter(([k]) => k.startsWith('Icon')) as [string, (p: { size?: number }) => React.ReactElement][]
    expect(entries.length).toBeGreaterThan(10)
    for (const [, Icon] of entries) {
      const { container, unmount } = render(<Icon />)
      const svg = container.querySelector('svg')!
      expect(svg).toHaveAttribute('aria-hidden', 'true')
      expect(svg).toHaveAttribute('width')
      unmount()
      const sized = render(<Icon size={40} />)
      expect(sized.container.querySelector('svg')).toHaveAttribute('width', '40')
      sized.unmount()
    }
  })
})

describe('inviteUtils', () => {
  it('formats countdowns', () => {
    expect(formatCountdown(0)).toBe('0:00')
    expect(formatCountdown(65)).toBe('1:05')
    expect(formatCountdown(600)).toBe('10:00')
  })
  it('builds an encoded join link with the code in the fragment', () => {
    const link = joinLink('A B&1')
    expect(link).toMatch(/\/join#code=A%20B%261$/)
  })
})
