import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeader } from './AppHeader'
import { ConnectionLamp } from './ConnectionLamp'
import { LeadLayout } from './LeadLayout'
import { StatusPanel } from './StatusPanel'
import * as Icons from './Icons'
import { formatCountdown, joinLink } from './inviteUtils'

const signOut = vi.fn()
let userName: string | undefined = 'Marta'
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ userName, signOut }),
}))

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
  it('renders the skip link and the nested route inside the Lead scope', () => {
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
    expect(screen.getByText('child content').closest('.lead')).not.toBeNull()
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

describe('StatusPanel lead scope', () => {
  it('takes the Lead tokens only when asked to', () => {
    const { container, rerender } = render(<StatusPanel tone="loading" title="T" />)
    expect(container.querySelector('main')).not.toHaveClass('lead')
    rerender(<StatusPanel lead tone="loading" title="T" />)
    expect(container.querySelector('main')).toHaveClass('lead')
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
