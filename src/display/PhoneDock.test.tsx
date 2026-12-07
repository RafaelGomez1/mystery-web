import { act, screen, within } from '@testing-library/react'
import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PhoneEntry } from '../api/client'
import { config } from '../config'
import { renderRoute } from '../test/render'
import { apiError } from '../test/handlers'
import { server } from '../test/server'
import { PhoneDock } from './PhoneDock'

const at = '2026-12-06T10:00:00Z'
const message = (number: number, text: string, sender: object = { type: 'known', characterId: 'c', name: 'Elvira' }) =>
  ({ type: 'message', number, phoneEventId: `p${number}`, receivedAt: at, sender, content: { type: 'text', text } }) as unknown as PhoneEntry

const entries: PhoneEntry[] = [
  message(1, 'Sé lo que pasó', { type: 'unknown', label: '' }),
  { type: 'call', number: 2, phoneEventId: 'p2', receivedAt: at, caller: { type: 'known', characterId: 'c2', name: 'Ramón' } } as unknown as PhoneEntry,
  { type: 'message', number: 3, phoneEventId: 'p3', receivedAt: at, sender: { type: 'known', characterId: 'c1', name: 'Elvira' }, content: { type: 'voiceNote', key: 'k' } } as unknown as PhoneEntry,
  { type: 'message', number: 4, phoneEventId: 'p4', receivedAt: at, sender: { type: 'unknown', label: 'Anónimo' }, content: { type: 'image', key: 'k' } } as unknown as PhoneEntry,
]

const phoneUrl = `${config.apiBaseUrl}/v1/api/investigations/:id/phone`
const serve = (all: PhoneEntry[]) => server.use(http.get(phoneUrl, () => HttpResponse.json({ entries: all })))

afterEach(() => vi.useRealTimers())

describe('PhoneDock', () => {
  it('shows a loading state, then the empty message', async () => {
    serve([])
    renderRoute(<PhoneDock investigationId="inv-1" liveSignal={0} open onToggle={() => undefined} />)
    expect(screen.getByText('Descolgando…')).toBeInTheDocument()
    expect(await screen.findByText('El teléfono aún no ha sonado.')).toBeInTheDocument()
  })

  it('reports an error when the phone cannot be read', async () => {
    server.use(http.get(phoneUrl, () => apiError(500, 'X')))
    renderRoute(<PhoneDock investigationId="inv-1" liveSignal={0} open onToggle={() => undefined} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido leer el teléfono.')
  })

  it('lists newest first, marks the latest, and describes each kind of entry', async () => {
    serve(entries)
    renderRoute(<PhoneDock investigationId="inv-1" liveSignal={0} open onToggle={() => undefined} />)
    const list = await screen.findByRole('list', { name: 'Teléfono del caso' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[0]).toHaveTextContent('Mensaje de Anónimo')
    expect(items[0]).toHaveTextContent('Imagen recibida')
    expect(items[0]).toHaveTextContent('Nuevo')
    expect(items[0]).toHaveClass('is-latest')
    expect(items[1]).toHaveTextContent('Nota de voz de Elvira')
    expect(items[2]).toHaveTextContent('Llamada de Ramón')
    expect(items[2]).not.toHaveTextContent('Sonando…')
    expect(items[3]).toHaveTextContent('Mensaje de Número desconocido')
    expect(items[3]).toHaveTextContent('Sé lo que pasó')
    expect(items[1]).not.toHaveTextContent('Nuevo')
  })

  it('counts entries and toggles from the header', async () => {
    serve(entries)
    const onToggle = vi.fn()
    renderRoute(<PhoneDock investigationId="inv-1" liveSignal={0} open onToggle={onToggle} />)
    await screen.findByRole('list')
    const head = screen.getByRole('button', { name: /Teléfono/ })
    expect(head).toHaveAttribute('aria-expanded', 'true')
    expect(head).toHaveTextContent('4')
    expect(head).toHaveTextContent('Ocultar el teléfono')
    await userEvent.click(head)
    expect(onToggle).toHaveBeenCalled()
  })

  it('collapses its body when closed', async () => {
    serve(entries)
    const { container } = renderRoute(<PhoneDock investigationId="inv-1" liveSignal={0} open={false} onToggle={() => undefined} />)
    const head = screen.getByRole('button', { name: /Teléfono/ })
    expect(head).toHaveAttribute('aria-expanded', 'false')
    expect(head).toHaveTextContent('Mostrar el teléfono')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(container.querySelector('.dock')).toHaveClass('is-closed')
  })

  it('keeps reading pages of 100 until a short page', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => message(i + 1, `m${i + 1}`))
    const page2 = [message(101, 'última')]
    const afters: string[] = []
    server.use(
      http.get(phoneUrl, ({ request }) => {
        const after = new URL(request.url).searchParams.get('after') ?? ''
        afters.push(after)
        return HttpResponse.json({ entries: after === '0' ? page1 : page2 })
      }),
    )
    renderRoute(<PhoneDock investigationId="inv-1" liveSignal={0} open onToggle={() => undefined} />)
    expect(await screen.findByText('última')).toBeInTheDocument()
    expect(afters.slice(0, 2)).toEqual(['0', '100'])
    expect(screen.getByRole('button', { name: /Teléfono/ })).toHaveTextContent('101')
  })

  describe('live arrivals', () => {
    let bump: () => void = () => undefined
    function Harness() {
      const [signal, setSignal] = useState(0)
      bump = () => setSignal((n) => n + 1)
      return <PhoneDock investigationId="inv-1" liveSignal={signal} open onToggle={() => undefined} />
    }

    it('does not animate entries held on load', async () => {
      serve(entries)
      const { container } = renderRoute(<Harness />)
      await screen.findByRole('list')
      expect(container.querySelectorAll('.is-ring, .is-buzz')).toHaveLength(0)
    })

    it('rings a new call and buzzes a new message when data and live signal land together, then settles after 4 seconds', async () => {
      serve([message(1, 'viejo')])
      const { container, client } = renderRoute(<Harness />)
      await screen.findByText('viejo')
      vi.useFakeTimers({ shouldAdvanceTime: true })
      act(() => {
        client.setQueryData(['phone', 'inv-1'], [
        message(1, 'viejo'),
        message(2, 'nuevo'),
        { type: 'call', number: 3, phoneEventId: 'p3', receivedAt: at, caller: { type: 'known', characterId: 'c', name: 'Ramón' } } as unknown as PhoneEntry,
      ])
        bump()
      })
      expect(screen.getByText('Llamada de Ramón')).toBeInTheDocument()
      expect(container.querySelector('.dock-item.is-ring')).toHaveTextContent('Sonando…')
      expect(container.querySelector('.dock-item.is-buzz')).toHaveTextContent('nuevo')
      expect(container.querySelectorAll('.dock-item.is-buzz, .dock-item.is-ring')).toHaveLength(2)
      act(() => void vi.advanceTimersByTime(4100))
      expect(container.querySelectorAll('.is-buzz, .is-ring')).toHaveLength(0)
      expect(screen.queryByText('Sonando…')).not.toBeInTheDocument()
    })

    // SUSPECTED SOURCE BUG: in the real stream the signal is counted right away and the refetch lands
    // later, so by the time the new entry arrives `liveSignal > state.signal` is false and nothing animates.
    // `it.fails` documents the intended behaviour; flip to `it` when PhoneDock is fixed.
    it.fails('animates a new entry whose data arrives after the live signal (stream order)', async () => {
      serve([message(1, 'viejo')])
      const { container, client } = renderRoute(<Harness />)
      await screen.findByText('viejo')
      serve([message(1, 'viejo'), message(2, 'nuevo')])
      await act(async () => {
        void client.invalidateQueries({ queryKey: ['phone', 'inv-1'] })
        bump()
      })
      await screen.findByText('nuevo')
      expect(container.querySelector('.dock-item.is-buzz')).toBeInTheDocument()
    })

    it('does not animate entries a reconnect replays (no live signal)', async () => {
      serve([message(1, 'viejo')])
      const { container, client } = renderRoute(<Harness />)
      await screen.findByText('viejo')
      serve([message(1, 'viejo'), message(2, 'repetido')])
      await act(async () => {
        await client.invalidateQueries({ queryKey: ['phone', 'inv-1'] })
      })
      expect(await screen.findByText('repetido')).toBeInTheDocument()
      expect(container.querySelectorAll('.is-buzz, .is-ring')).toHaveLength(0)
    })
  })
})
