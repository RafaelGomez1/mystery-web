import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { config } from '../config'
import { seatStore } from '../seat/seatStore'
import { apiError } from '../test/handlers'
import { renderRoute } from '../test/render'
import { server } from '../test/server'
import DetectiveJoin from './DetectiveJoin'

const endpoint = `${config.apiBaseUrl}/v1/api/investigations/members/detective`
const mountJoin = () => renderRoute(<DetectiveJoin />, { path: '/join', route: '/join' })

afterEach(() => window.history.replaceState(null, '', '/'))

describe('DetectiveJoin errors and states', () => {
  it('disables Entrar until there is a code, and ignores a blank one', async () => {
    mountJoin()
    const enter = screen.getByRole('button', { name: 'Entrar' })
    expect(enter).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Código de invitación'), '   ')
    expect(enter).toBeDisabled()
  })

  it('explains a network failure, and focuses the code field for the fix', async () => {
    server.use(http.post(endpoint, () => HttpResponse.error()))
    mountJoin()
    const input = screen.getByLabelText('Código de invitación')
    await userEvent.type(input, 'abc{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión con el servidor')
    expect(input).toHaveFocus()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'invite-code-error')
  })

  it('says the investigation is full', async () => {
    server.use(http.post(endpoint, () => apiError(409, 'INVESTIGATION_FULL')))
    mountJoin()
    await userEvent.type(screen.getByLabelText('Código de invitación'), 'abc{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('La investigación está completa')
  })

  it('clears the error as soon as the code is edited', async () => {
    server.use(http.post(endpoint, () => apiError(404, 'INVESTIGATION_NOT_JOINABLE')))
    mountJoin()
    const input = screen.getByLabelText('Código de invitación')
    await userEvent.type(input, 'abc{Enter}')
    await screen.findByText(/No se puede entrar/)
    await userEvent.type(input, 'd')
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    expect(input).not.toHaveAttribute('aria-invalid')
  })

  it('shows progress while joining, and does not send a second request', async () => {
    let calls = 0
    server.use(
      http.post(endpoint, async () => {
        calls += 1
        await delay(50)
        return HttpResponse.json({ id: 'm1', investigationId: 'inv-1', role: 'DETECTIVE', registeredAt: 'x' }, { status: 201 })
      }),
    )
    mountJoin()
    await userEvent.type(screen.getByLabelText('Código de invitación'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('button', { name: 'Abriendo la puerta…' })).toBeDisabled()
    // A nameless member still gets a seat and a welcome.
    expect(await screen.findByRole('button', { name: 'Abrir el expediente' })).toBeInTheDocument()
    expect(calls).toBe(1)
    expect(seatStore.get('inv-1', 'DETECTIVE')?.role).toBe('DETECTIVE')
    expect(seatStore.get('inv-1', 'DETECTIVE')?.name).toBeUndefined()
  })

  it('a link with an empty code falls back to the typed form', () => {
    window.history.replaceState(null, '', '/join#code=')
    mountJoin()
    expect(screen.getByLabelText('Código de invitación')).toBeInTheDocument()
  })
})
