import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PhoneFeed } from './PhoneFeed'

const calls: number[] = []
const entry = (n: number) => ({
  type: 'message', number: n, phoneEventId: `e${n}`, receivedAt: '2026-01-01T10:00:00Z',
  sender: { type: 'unknown', label: 'X' }, content: { type: 'text', text: `msg ${n}` },
})

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return {
    ...mod,
    api: {
      ...mod.api,
      searchPhone: async (_id: string, after: number) => {
        calls.push(after)
        const from = after + 1
        const to = Math.min(after + 100, 130)
        return { entries: Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => entry(from + i)) }
      },
    },
  }
})

describe('PhoneFeed paging', () => {
  it('keeps reading after the last number until a short page', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PhoneFeed investigationId="inv" />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('msg 130')).toBeInTheDocument()
    expect(calls).toEqual([0, 100])
  })
})
