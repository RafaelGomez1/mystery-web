import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

let signedIn = true

vi.mock('./auth/AuthProvider', () => ({ AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
vi.mock('./auth/Session', async () => {
  const { Navigate, Outlet } = await import('react-router')
  return { Session: () => (signedIn ? <Outlet /> : <Navigate to="/signin" replace />) }
})
vi.mock('./components/LeadLayout', async () => {
  const { Outlet } = await import('react-router')
  return { LeadLayout: () => (<div data-testid="layout"><Outlet /></div>) }
})
vi.mock('./pages/SignIn', () => ({ default: () => <p>página signin</p> }))
vi.mock('./pages/Callback', () => ({ default: () => <p>página callback</p> }))
vi.mock('./pages/CaseList', () => ({ default: () => <p>página casos</p> }))
vi.mock('./pages/Desk', async () => {
  const { useParams } = await import('react-router')
  return { default: function DeskStub() { return <p>mesa {useParams().investigationId}</p> } }
})
vi.mock('./display/DisplayJoin', () => ({ default: () => <p>display join</p> }))
vi.mock('./display/DisplayLive', async () => {
  const { useParams } = await import('react-router')
  return { default: function DisplayStub() { return <p>display {useParams().investigationId}</p> } }
})
vi.mock('./detective/DetectiveJoin', () => ({ default: () => <p>detective join</p> }))
vi.mock('./detective/DetectiveLive', async () => {
  const { useParams } = await import('react-router')
  return { default: function DetectiveStub() { return <p>detective {useParams().investigationId}</p> } }
})

function go(path: string) {
  window.history.pushState({}, '', path)
  return render(<App />)
}

describe('App routing', () => {
  beforeEach(() => {
    signedIn = true
  })

  // Must stay first: lazy() caches the chunk once resolved.
  it('shows the lazy-loading status while a route chunk loads', async () => {
    go('/lead')
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Buscando en el archivo…')
    expect(status.querySelector('.printbox')).not.toBeNull()
    expect(screen.queryByText('Un momento…')).not.toBeInTheDocument()
    expect(await screen.findByText('página casos')).toBeInTheDocument()
  })

  // Also before the routes below load these chunks: each title names what is opening.
  it.each([
    ['/lead/inv-7', 'Abriendo el caso…', 'mesa inv-7'],
    ['/display/join', 'Preparando la pantalla…', 'display join'],
    ['/join', 'Abriendo el caso…', 'detective join'],
  ])('shows the fingerprint loader titled for %s while it loads', async (path, title, page) => {
    const { unmount } = go(path)
    expect(screen.getByRole('status')).toHaveTextContent(title)
    expect(await screen.findByText(page)).toBeInTheDocument()
    unmount()
  })

  it('redirects / to the sign-in page, which forwards signed-in leads on', async () => {
    go('/')
    expect(await screen.findByText('página signin')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/signin')
  })

  it('sends a signed-out visitor of /lead to /signin', async () => {
    signedIn = false
    go('/lead')
    expect(await screen.findByText('página signin')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/signin')
  })

  it('opens the desk of an investigation under /lead/:id', async () => {
    go('/lead/inv-7')
    expect(await screen.findByText('mesa inv-7')).toBeInTheDocument()
  })

  it.each([
    ['/signin', 'página signin'],
    ['/callback', 'página callback'],
    ['/join', 'detective join'],
    ['/detective/d-1', 'detective d-1'],
    ['/display/join', 'display join'],
    ['/display/x-9', 'display x-9'],
  ])('routes %s without the lead gate', async (path, text) => {
    signedIn = false
    go(path)
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.queryByTestId('layout')).not.toBeInTheDocument()
  })

  it('renders the real not-found page for unknown paths', async () => {
    go('/no/such/page')
    expect(await screen.findByRole('heading', { name: 'Aquí no hay nada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/lead')
  })
})
