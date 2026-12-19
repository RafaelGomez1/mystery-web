import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { previewCases } from '../preview/fixtures'
import { server } from '../test/server'

const getTokens = vi.fn()
vi.mock('../auth/useLeadAuth', () => ({ useLeadAuth: () => ({ getTokens }) }))

import { useCases, useFinishIntro, useIntro, useStartIntro } from './hooks'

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

describe('intro hooks', () => {
  it('reads the intro as the display seat', async () => {
    let search = ''
    server.use(http.get(`${config.apiBaseUrl}/v1/api/investigations/i1/intro`, ({ request }) => {
      search = new URL(request.url).search
      return HttpResponse.json({ phase: 'STARTED', url: 'https://v/x.mp4' })
    }))
    const { result } = renderHook(() => useIntro('i1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ phase: 'STARTED', url: 'https://v/x.mp4' })
    expect(search).toBe('?seat=display')
  })

  it('does not read the intro while disabled', () => {
    const { result } = renderHook(() => useIntro('i1', false), { wrapper: wrapper() })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('starts the intro with the bearer token and re-reads the investigation', async () => {
    getTokens.mockResolvedValue({ accessToken: 'fake-access', idToken: 'i' })
    let auth: string | null = null
    server.use(http.post(`${config.apiBaseUrl}/v1/api/investigations/i1/intro/start`, ({ request }) => {
      auth = request.headers.get('Authorization')
      return new HttpResponse(null, { status: 204 })
    }))
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useStartIntro('i1'), { wrapper: wrap })
    await act(() => result.current.mutateAsync())
    expect(auth).toBe('Bearer fake-access')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['investigation', 'i1'] })
  })

  it('surfaces the error of a refused start', async () => {
    getTokens.mockResolvedValue({ accessToken: 't', idToken: 'i' })
    server.use(http.post(`${config.apiBaseUrl}/v1/api/investigations/i1/intro/start`, () => HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 })))
    const { result } = renderHook(() => useStartIntro('i1'), { wrapper: wrapper() })
    await act(async () => void (await result.current.mutateAsync().catch(() => undefined)))
    await waitFor(() => expect(result.current.error).toMatchObject({ status: 403, code: 'FORBIDDEN' }))
  })

  it('finishes the intro as the given seat and refreshes both reads', async () => {
    let search = ''
    server.use(http.post(`${config.apiBaseUrl}/v1/api/investigations/i1/intro/finish`, ({ request }) => {
      search = new URL(request.url).search
      return new HttpResponse(null, { status: 204 })
    }))
    const client = new QueryClient()
    const spy = vi.spyOn(client, 'invalidateQueries')
    const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useFinishIntro('i1', 'LEAD'), { wrapper: wrap })
    await act(() => result.current.mutateAsync())
    expect(search).toBe('?seat=lead')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['investigation', 'i1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['intro', 'i1'] })
  })
})
