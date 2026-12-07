import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { previewCases } from '../preview/fixtures'
import { server } from '../test/server'

const getTokens = vi.fn()
vi.mock('../auth/useLeadAuth', () => ({ useLeadAuth: () => ({ getTokens }) }))

import { useCases } from './hooks'

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useCases', () => {
  it('fetches the cases with the access token as bearer', async () => {
    getTokens.mockResolvedValue({ accessToken: 'fake-access', idToken: 'fake-id' })
    let auth: string | null = null
    server.use(
      http.get(`${config.apiBaseUrl}/v1/api/cases`, ({ request }) => {
        auth = request.headers.get('Authorization')
        return HttpResponse.json(previewCases)
      }),
    )
    const { result } = renderHook(() => useCases(), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(previewCases)
    expect(auth).toBe('Bearer fake-access')
  })

  it('surfaces an ApiError when the API fails', async () => {
    getTokens.mockResolvedValue({ accessToken: 't', idToken: 'i' })
    server.use(http.get(`${config.apiBaseUrl}/v1/api/cases`, () => HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 })))
    const { result } = renderHook(() => useCases(), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toMatchObject({ status: 403, code: 'FORBIDDEN' })
  })
})
