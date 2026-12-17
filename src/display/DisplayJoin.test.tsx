import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seatStore } from '../seat/seatStore'
import { arrival } from './arrival'
import DisplayJoin from './DisplayJoin'
import { sound } from './sound'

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

/** The digits on the ticket, as it shows them. */
const shown = () => document.querySelector('.djoin__slots')?.textContent

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

describe('DisplayJoin', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()))
  afterEach(() => {
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('starts getting the sounds ready while the code is typed', () => {
    const preload = vi.spyOn(sound, 'preload').mockImplementation(() => undefined)
    mount()
    expect(preload).toHaveBeenCalledTimes(1)
    preload.mockRestore()
  })

  it('says one generic thing for every failed code and never echoes it', async () => {
    vi.mocked(fetch).mockResolvedValue(json(404, { code: 'INVESTIGATION_NOT_JOINABLE' }))
    mount()
    await userEvent.keyboard('12345678')
    expect(await screen.findByRole('alert')).toHaveTextContent('Código sin caso abierto')
    expect(screen.getByRole('alert').textContent).not.toContain('12345678')
  })

  it('shows the code in two groups of four that fill as it is typed', async () => {
    mount()
    const groups = () => [...document.querySelectorAll('.djoin__group')].map((g) => g.textContent)
    const next = () => [...document.querySelectorAll('.djoin__slot')].findIndex((s) => s.classList.contains('is-next'))
    expect(groups()).toEqual(['', ''])
    expect(next()).toBe(0)
    await userEvent.keyboard('04817')
    expect(groups()).toEqual(['0481', '7'])
    expect(next()).toBe(5)
  })

  it('registers the display with the typed code, keeps the seat and opens the wall', async () => {
    vi.mocked(fetch).mockResolvedValue(
      json(201, { id: 'm1', investigationId: 'inv-1', role: 'DISPLAY', registeredAt: '2026-12-06T10:00:00Z' }),
    )
    arrival.clear()
    mount()
    await userEvent.keyboard('04817352')
    // The ticket is stamped and holds for a moment, then the wall opens and plays its arrival.
    expect(await screen.findByRole('status')).toHaveTextContent('Acceso concedido')
    expect(document.querySelector('.djoin__stamp')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('button', { name: 'Entrando…' })).toBeDisabled()
    expect(arrival.peek()).toBe(true)
    expect(await screen.findByText('live wall')).toBeInTheDocument()
    arrival.clear()
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(String(url)).toContain('/v1/api/investigations/members/display')
    expect(init).toMatchObject({ method: 'POST', credentials: 'include', body: JSON.stringify({ displayCode: '04817352' }) })
    expect(seatStore.get('inv-1', 'DISPLAY')).toMatchObject({ role: 'DISPLAY', memberId: 'm1' })
  })

  it('starts on the keypad: nothing on the ticket can take the focus', () => {
    mount()
    expect(screen.getByRole('button', { name: '1' })).toHaveFocus()
    expect(document.querySelector('.djoin__ticket')!.querySelectorAll('input, button, a, [tabindex], [contenteditable]')).toHaveLength(0)
  })

  it('reads the code out as it fills', async () => {
    mount()
    await userEvent.keyboard('048')
    expect(screen.getByRole('group', { name: 'Código del tablero' }).querySelector('[aria-live]')).toHaveTextContent('0 4 8')
  })

  it('takes a pasted code, whatever separates its digits', async () => {
    mount()
    await userEvent.paste('sin cifras')
    expect(shown()).toBe('')
    await userEvent.paste('0481 73')
    expect(shown()).toBe('048173')
  })

  it('Backspace removes the last digit, and is left to the TV once the code is empty', async () => {
    mount()
    await userEvent.keyboard('04{Backspace}')
    expect(shown()).toBe('0')
    await userEvent.keyboard('{Backspace}')
    expect(shown()).toBe('')
    const back = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })
    document.activeElement!.dispatchEvent(back)
    expect(back.defaultPrevented).toBe(false)
  })

  it('accepts digits from the on-screen pad', async () => {
    mount()
    await userEvent.click(screen.getByRole('button', { name: '4' }))
    await userEvent.click(screen.getByRole('button', { name: '2' }))
    expect(shown()).toBe('42')
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    expect(shown()).toBe('4')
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
    const posts = vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(posts).toHaveLength(1)
    // The wall's first reads are already on their way, under the stamp.
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('/investigations/inv-2'))).toBe(true))
  })
})
