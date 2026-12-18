import { act, screen } from '@testing-library/react'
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

const fromLink = (code = 'abc') => {
  window.history.replaceState(null, '', `/join#code=${code}`)
  return mountJoin()
}

describe('DetectiveJoin errors and states', () => {
  it('a cut line offers a retry that sends the same code again and gets in', async () => {
    const codes: unknown[] = []
    let calls = 0
    server.use(
      http.post(endpoint, async ({ request }) => {
        codes.push(((await request.json()) as { inviteCode: string }).inviteCode)
        calls += 1
        return calls === 1 ? HttpResponse.error() : HttpResponse.json({ id: 'm1', investigationId: 'inv-1', role: 'DETECTIVE', name: 'Lince Astuto', registeredAt: 'x' }, { status: 201 })
      }),
    )
    fromLink('k7q')
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent('No hemos podido hablar con Central')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: /Lince Astuto/ }, { timeout: 4000 })).toBeInTheDocument()
    expect(codes).toEqual(['k7q', 'k7q'])
  })

  it('says the investigation is full, with nothing to press', async () => {
    server.use(http.post(endpoint, () => apiError(409, 'INVESTIGATION_FULL')))
    fromLink()
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent('No caben más agentes en este caso')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a nameless member still gets a seat and a welcome, from one request', async () => {
    let calls = 0
    server.use(
      http.post(endpoint, async () => {
        calls += 1
        await delay(50)
        return HttpResponse.json({ id: 'm1', investigationId: 'inv-1', role: 'DETECTIVE', registeredAt: 'x' }, { status: 201 })
      }),
    )
    fromLink()
    expect(await screen.findByRole('button', { name: 'Abrir el expediente' }, { timeout: 8000 })).toBeInTheDocument()
    expect(calls).toBe(1)
    expect(seatStore.get('inv-1', 'DETECTIVE')?.role).toBe('DETECTIVE')
    expect(seatStore.get('inv-1', 'DETECTIVE')?.name).toBeUndefined()
  }, 10_000)

  it.each([['/join'], ['/join#code=']])('%s without a code asks for the link again: no field, no request', (url) => {
    let calls = 0
    server.use(http.post(endpoint, () => ((calls += 1), HttpResponse.error())))
    window.history.replaceState(null, '', url)
    mountJoin()
    expect(screen.getByRole('heading', { name: 'Pase incompleto' })).toBeInTheDocument()
    expect(screen.getByText(/Pide al inspector que te lo envíe otra vez/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(document.querySelector('.teletype')).toBeNull()
    expect(calls).toBe(0)
  })
  it.each([
    ['a refused pass', 'not-the-code'],
    ['a link without a code', ''],
  ])('after %s, a new link opened in the same tab is taken without a reload', async (_, first) => {
    const codes: string[] = []
    server.use(
      http.post(endpoint, async ({ request }) => {
        const { inviteCode } = (await request.json()) as { inviteCode: string }
        codes.push(inviteCode)
        return inviteCode === 'good'
          ? HttpResponse.json({ id: 'm1', investigationId: 'inv-1', role: 'DETECTIVE', name: 'Lince Astuto', registeredAt: 'x' }, { status: 201 })
          : apiError(404, 'INVESTIGATION_NOT_JOINABLE')
      }),
    )
    if (first) {
      fromLink(first)
      await screen.findByRole('alert', {}, { timeout: 4000 })
    } else {
      window.history.replaceState(null, '', '/join')
      mountJoin()
      screen.getByRole('heading', { name: 'Pase incompleto' })
    }
    // Only the hash changes: the browser loads nothing and fires `hashchange`.
    act(() => {
      window.history.replaceState(null, '', '/join#code=good')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(window.location.hash).toBe('')
    expect(await screen.findByRole('heading', { name: /Lince Astuto/ }, { timeout: 8000 })).toBeInTheDocument()
    expect(codes).toEqual(first ? [first, 'good'] : ['good'])
  }, 10_000)

  it('a hash change without a code changes nothing', () => {
    window.history.replaceState(null, '', '/join')
    mountJoin()
    act(() => {
      window.history.replaceState(null, '', '/join#other')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.getByRole('heading', { name: 'Pase incompleto' })).toBeInTheDocument()
  })
})
