import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seatStore } from '../seat/seatStore'
import DetectiveJoin from './DetectiveJoin'

function mount() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/join']}>
        <Routes>
          <Route path="/join" element={<DetectiveJoin />} />
          <Route path="/detective/:investigationId" element={<p>cuaderno</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const member = { id: 'm1', investigationId: 'inv-1', role: 'DETECTIVE', name: 'Lince Astuto', registeredAt: 'x' }

describe('DetectiveJoin', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()))
  afterEach(() => {
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('says one generic thing for every refused code and never echoes it', async () => {
    vi.mocked(fetch).mockResolvedValue(json(404, { code: 'INVESTIGATION_NOT_JOINABLE' }))
    window.history.replaceState(null, '', '/join#code=secret-code')
    mount()
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent('Este pase ya no sirve. Pide uno nuevo al inspector.')
    expect(document.body.textContent).not.toContain('secret-code')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('opens on the teletype, registers once, keeps the seat and shows the welcome before the notebook', async () => {
    vi.mocked(fetch).mockResolvedValue(json(201, member))
    window.history.replaceState(null, '', '/join#code=abc')
    mount()
    // No form: the machine is up from the first frame while the code is checked.
    expect(document.querySelector('.teletype')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(await screen.findByRole('heading', { name: /Lince Astuto/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Tu nombre en clave: Lince Astuto.')
    // Nothing opens the case early, not even a key on the button it covers.
    await userEvent.keyboard('{Escape}{Tab}{Enter}')
    expect(document.querySelector('.teletype')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('.teletype')).toBeNull(), { timeout: 8000 })
    expect(screen.getByRole('button', { name: 'Abrir el expediente' })).toHaveFocus()
    expect(seatStore.get('inv-1', 'DETECTIVE')).toMatchObject({ role: 'DETECTIVE', name: 'Lince Astuto', memberId: 'm1' })
    await userEvent.click(screen.getByRole('button', { name: 'Abrir el expediente' }))
    expect(await screen.findByText('cuaderno')).toBeInTheDocument()
  }, 12_000)

  it('joins from the link, removes the code from the address bar and sends it once', async () => {
    vi.mocked(fetch).mockResolvedValue(json(201, member))
    window.history.replaceState(null, '', '/join#code=abc%2Fdef')
    mount()
    await screen.findByRole('heading', { name: /Lince Astuto/ })
    expect(window.location.hash).toBe('')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual({ inviteCode: 'abc/def' })
  })

  it('takes a returning detective straight back in without registering again', async () => {
    seatStore.save({ investigationId: 'inv-1', memberId: 'm1', role: 'DETECTIVE', name: 'Lince Astuto' })
    mount()
    expect(await screen.findByText('cuaderno')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('asks the server again when it ran out of names', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(json(503, { code: 'DETECTIVE_NAME_GENERATION_EXHAUSTED' }))
      .mockResolvedValue(json(201, member))
    window.history.replaceState(null, '', '/join#code=abc')
    const client = new QueryClient()
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/join']}>
          <Routes>
            <Route path="/join" element={<DetectiveJoin />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await waitFor(() => expect(screen.getByRole('heading', { name: /Lince Astuto/ })).toBeInTheDocument(), { timeout: 3000 })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
