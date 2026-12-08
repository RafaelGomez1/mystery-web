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

afterEach(() => window.history.replaceState(null, '', '/'))

describe('DisplayJoin errors and states', () => {
  it('explains a network failure differently from a wrong code', async () => {
    server.use(http.post(endpoint, () => HttpResponse.error()))
    mountJoin()
    await userEvent.type(screen.getByLabelText('Código de la pantalla'), '12345678')
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión con el servidor')
  })

  it('clears the error when the code changes and lets the user try again', async () => {
    server.use(http.post(endpoint, () => apiError(404, 'INVESTIGATION_NOT_JOINABLE')))
    mountJoin()
    const input = screen.getByLabelText('Código de la pantalla') as HTMLInputElement
    await userEvent.type(input, '12345678')
    await screen.findByText(/No se puede entrar/)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    await waitFor(() => expect(screen.getByRole('alert')).toBeEmptyDOMElement())
    expect(input.value).toBe('1234567')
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
    const input = screen.getByLabelText('Código de la pantalla') as HTMLInputElement
    await userEvent.type(input, '12ab34-56')
    expect(input.value).toBe('123456')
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
    await userEvent.type(screen.getByLabelText('Código de la pantalla'), '12345678')
    expect(await screen.findByRole('button', { name: 'Entrando…' })).toBeDisabled()
    await screen.findByText(/No se puede entrar/)
    expect(calls).toBe(1)
  })

  it('submits the form from the keyboard once the code is complete after a failed try', async () => {
    let calls = 0
    server.use(
      http.post(endpoint, () => {
        calls += 1
        return apiError(404, 'X')
      }),
    )
    mountJoin()
    const input = screen.getByLabelText('Código de la pantalla')
    await userEvent.type(input, '12345678')
    await screen.findByText(/No se puede entrar/)
    await userEvent.type(input, '{Enter}')
    await waitFor(() => expect(calls).toBe(2))
  })

  it('a short code in the link prefills the field without joining', () => {
    window.history.replaceState(null, '', '/display/join#code=0481')
    mountJoin()
    expect((screen.getByLabelText('Código de la pantalla') as HTMLInputElement).value).toBe('0481')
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
    const input = screen.getByLabelText('Código de la pantalla')
    await userEvent.type(input, '12345678')
    await userEvent.type(input, '{Enter}{Enter}')
    await screen.findByText(/No se puede entrar/)
    expect(calls).toBe(1)
  })
})
