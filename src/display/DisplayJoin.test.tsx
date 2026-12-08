import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seatStore } from '../seat/seatStore'
import DisplayJoin from './DisplayJoin'

function mount() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/display/join']}>
        <Routes>
          <Route path="/display/join" element={<DisplayJoin />} />
          <Route path="/display/:investigationId" element={<p>live wall</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

describe('DisplayJoin', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()))
  afterEach(() => {
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('says one generic thing for every failed code and never echoes it', async () => {
    vi.mocked(fetch).mockResolvedValue(json(404, { code: 'INVESTIGATION_NOT_JOINABLE' }))
    mount()
    await userEvent.type(screen.getByLabelText('Código de la pantalla'), '12345678')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede entrar con ese código')
    expect(screen.getByRole('alert').textContent).not.toContain('12345678')
  })

  it('shows the code in two groups of four that fill as it is typed', async () => {
    mount()
    const groups = () => [...document.querySelectorAll('.djoin__group')].map((g) => g.textContent)
    expect(groups()).toEqual(['····', '····'])
    await userEvent.type(screen.getByLabelText('Código de la pantalla'), '04817')
    expect(groups()).toEqual(['0481', '7···'])
  })

  it('registers the display with the typed code, keeps the seat and opens the wall', async () => {
    vi.mocked(fetch).mockResolvedValue(
      json(201, { id: 'm1', investigationId: 'inv-1', role: 'DISPLAY', registeredAt: '2026-12-06T10:00:00Z' }),
    )
    mount()
    await userEvent.type(screen.getByLabelText('Código de la pantalla'), '04817352')
    expect(await screen.findByText('live wall')).toBeInTheDocument()
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(String(url)).toContain('/v1/api/investigations/members/display')
    expect(init).toMatchObject({ method: 'POST', credentials: 'include', body: JSON.stringify({ displayCode: '04817352' }) })
    expect(seatStore.get('inv-1', 'DISPLAY')).toMatchObject({ role: 'DISPLAY', memberId: 'm1' })
  })

  it('accepts digits from the on-screen pad', async () => {
    mount()
    const input = screen.getByLabelText('Código de la pantalla') as HTMLInputElement
    await userEvent.click(screen.getByRole('button', { name: '4' }))
    await userEvent.click(screen.getByRole('button', { name: '2' }))
    expect(input.value).toBe('42')
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    expect(input.value).toBe('4')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
  })

  it('reads the code from the link fragment, joins, and removes the code from the address bar', async () => {
    vi.mocked(fetch).mockResolvedValue(
      json(201, { id: 'm2', investigationId: 'inv-2', role: 'DISPLAY', registeredAt: '2026-12-06T10:00:00Z' }),
    )
    window.history.replaceState(null, '', '/display/join#code=04817352')
    mount()
    expect(await screen.findByText('live wall')).toBeInTheDocument()
    expect(window.location.hash).toBe('')
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  })
})
