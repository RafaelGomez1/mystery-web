import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { config } from '../config'
import { seatStore } from '../seat/seatStore'
import { apiError } from '../test/handlers'
import { renderRoute } from '../test/render'
import { server } from '../test/server'
import DisplayJoin from './DisplayJoin'

const endpoint = `${config.apiBaseUrl}/v1/api/investigations/members/display`
const mountJoin = () => renderRoute(<DisplayJoin />, { path: '/display/join', route: '/display/join' })
/** The digits on the ticket, as it shows them. */
const shown = () => document.querySelector('.djoin__slots')?.textContent

afterEach(() => window.history.replaceState(null, '', '/'))

describe('DisplayJoin errors and states', () => {
  it('explains a network failure differently from a wrong code', async () => {
    server.use(http.post(endpoint, () => HttpResponse.error()))
    mountJoin()
    await userEvent.keyboard('12345678')
    expect(await screen.findByRole('alert')).toHaveTextContent('Se ha cortado la línea')
  })

  it('clears the error when the code changes and lets the user try again', async () => {
    server.use(http.post(endpoint, () => apiError(404, 'INVESTIGATION_NOT_JOINABLE')))
    mountJoin()
    await userEvent.keyboard('12345678')
    await screen.findByText(/Código sin caso abierto/)
    expect(document.querySelector('.djoin__ticket')).toHaveClass('is-failed')
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    await waitFor(() => expect(screen.getByRole('alert')).toBeEmptyDOMElement())
    expect(shown()).toBe('1234567')
  })

  it('keeps only digits, at most 8, and submits through the Entrar button', async () => {
    let body: unknown
    server.use(
      http.post(endpoint, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ id: 'm1', investigationId: 'inv-9', role: 'DISPLAY', registeredAt: 'x' }, { status: 201 })
      }),
    )
    mountJoin()
    await userEvent.keyboard('12ab34-56')
    expect(shown()).toBe('123456')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: '7' }))
    await userEvent.click(screen.getByRole('button', { name: '0' }))
    await waitFor(() => expect(body).toEqual({ displayCode: '12345670' }))
    await waitFor(() => expect(seatStore.get('inv-9', 'DISPLAY')).toMatchObject({ role: 'DISPLAY' }))
  })

  it('shows "Entrando…" while joining and sends one request', async () => {
    let calls = 0
    server.use(
      http.post(endpoint, async () => {
        calls += 1
        await delay(50)
        return apiError(404, 'X')
      }),
    )
    mountJoin()
    await userEvent.keyboard('12345678')
    expect(await screen.findByRole('button', { name: 'Entrando…' })).toBeDisabled()
    await screen.findByText(/Código sin caso abierto/)
    expect(calls).toBe(1)
  })

  it('after a wrong code the focus is on Borrar, and the next digit starts a new code', async () => {
    let calls = 0
    server.use(
      http.post(endpoint, () => {
        calls += 1
        return apiError(404, 'X')
      }),
    )
    mountJoin()
    await userEvent.keyboard('12345678')
    await screen.findByText(/Código sin caso abierto/)
    expect(shown()).toBe('12345678')
    expect(screen.getByRole('button', { name: 'Borrar' })).toHaveFocus()
    await userEvent.keyboard('9')
    expect(shown()).toBe('9')
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    expect(calls).toBe(1)
  })

  it('after a network failure OK sends the same code again, and one more digit changes nothing', async () => {
    let calls = 0
    server.use(
      http.post(endpoint, () => {
        calls += 1
        return HttpResponse.error()
      }),
    )
    mountJoin()
    await userEvent.keyboard('12345678')
    await screen.findByText(/Se ha cortado la línea/)
    expect(screen.getByRole('button', { name: 'Entrar' })).toHaveFocus()
    await userEvent.keyboard('9')
    expect(shown()).toBe('12345678')
    expect(calls).toBe(1)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(calls).toBe(2))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar' })).toHaveFocus())
  })

  it('a short code in the link prefills the field without joining', () => {
    window.history.replaceState(null, '', '/display/join#code=0481')
    mountJoin()
    expect(shown()).toBe('0481')
    expect(window.location.hash).toBe('')
  })

  it('does not send a second request when Enter is pressed while joining', async () => {
    let calls = 0
    server.use(
      http.post(endpoint, async () => {
        calls += 1
        await delay(80)
        return apiError(404, 'X')
      }),
    )
    mountJoin()
    await userEvent.keyboard('12345678')
    await userEvent.keyboard('{Enter}{Enter}')
    await screen.findByText(/Código sin caso abierto/)
    expect(calls).toBe(1)
  })
})
