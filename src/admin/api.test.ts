import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { server } from '../test/server'
import { AdminApiError, adminApi, apiErrorMessage, isLocalUrl, normalizeBaseUrl, ping, cleanTokenText, tokenExpiry, tokenScopes, type AdminClient } from './api'

const BASE = 'http://admin.test'
const client = () => ({ baseUrl: BASE, token: 'tok', log: vi.fn<AdminClient['log']>() })

describe('urls', () => {
  it('normalizes http(s) URLs and rejects the rest', () => {
    expect(normalizeBaseUrl(' http://localhost:8080/ ')).toBe('http://localhost:8080')
    expect(normalizeBaseUrl('https://api.example.com/base//')).toBe('https://api.example.com/base')
    expect(normalizeBaseUrl('ftp://x')).toBeNull()
    expect(normalizeBaseUrl('not a url')).toBeNull()
  })

  it('knows local hosts', () => {
    expect(isLocalUrl('http://localhost:8080')).toBe(true)
    expect(isLocalUrl('http://127.0.0.1:1')).toBe(true)
    expect(isLocalUrl('http://[::1]:8080')).toBe(true)
    expect(isLocalUrl('http://api.localhost')).toBe(true)
    expect(isLocalUrl('https://api.example.com')).toBe(false)
    expect(isLocalUrl('nonsense')).toBe(false)
  })
})

describe('tokenScopes', () => {
  const token = (payload: unknown) => `h.${btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`
  it('reads the permissions claim', () => {
    expect(tokenScopes(token({ permissions: ['catalogue:create', 3] }))).toEqual(['catalogue:create'])
  })
  it('gives nothing for opaque or odd tokens', () => {
    expect(tokenScopes('opaque')).toEqual([])
    expect(tokenScopes(token({ permissions: 'x' }))).toEqual([])
  })
  it('reads the expiry in ms, or null', () => {
    expect(tokenExpiry(token({ exp: 1_800_000_000 }))).toBe(1_800_000_000_000)
    expect(tokenExpiry(token({}))).toBeNull()
    expect(tokenExpiry('opaque')).toBeNull()
  })
})

describe('cleanTokenText', () => {
  it('drops a Bearer prefix, JSON quotes and whitespace', () => {
    expect(cleanTokenText('  Bearer abc.def.ghi \n')).toBe('abc.def.ghi')
    expect(cleanTokenText('"abc.def.ghi"')).toBe('abc.def.ghi')
    expect(cleanTokenText("'Bearer abc'")).toBe('abc')
    expect(cleanTokenText('bearer  abc')).toBe('abc')
    expect(cleanTokenText('abc')).toBe('abc')
  })
})

describe('apiErrorMessage', () => {
  it('words each failure', () => {
    expect(apiErrorMessage(new Error('x'))).toBe('Something went wrong.')
    expect(apiErrorMessage(new AdminApiError(0, 'NETWORK'))).toMatch(/did not answer/)
    expect(apiErrorMessage(new AdminApiError(401, 'UNAUTHORIZED'))).toMatch(/missing, expired/)
    expect(apiErrorMessage(new AdminApiError(403, 'FORBIDDEN'))).toMatch(/scope/)
    expect(apiErrorMessage(new AdminApiError(404, 'CATALOGUE_CASE_NOT_FOUND'))).toBe('404 CATALOGUE_CASE_NOT_FOUND')
  })
})

describe('adminApi', () => {
  it('sends the bearer token and logs a JSON call', async () => {
    let auth: string | null = null
    server.use(http.get(`${BASE}/v1/api/catalogue/cases`, ({ request }) => ((auth = request.headers.get('Authorization')), HttpResponse.json([]))))
    const c = client()
    expect(await adminApi.list(c)).toEqual([])
    expect(auth).toBe('Bearer tok')
    expect(c.log).toHaveBeenCalledWith(expect.objectContaining({ method: 'GET', status: 200, ok: true }))
  })

  it('creates, publishes and deletes', async () => {
    let body: unknown
    server.use(
      http.post(`${BASE}/v1/api/catalogue/cases`, async ({ request }) => ((body = await request.json()), HttpResponse.json({ id: 'i', caseReference: 'R' }, { status: 201 }))),
      http.post(`${BASE}/v1/api/catalogue/cases/i/publish`, () => new HttpResponse(null, { status: 204 })),
      http.delete(`${BASE}/v1/api/catalogue/cases/i`, () => new HttpResponse(null, { status: 204 })),
    )
    expect(await adminApi.create(client(), { title: 't' })).toEqual({ id: 'i', caseReference: 'R' })
    expect(body).toEqual({ title: 't' })
    await expect(adminApi.publish(client(), 'i')).resolves.toBeUndefined()
    await expect(adminApi.remove(client(), 'i')).resolves.toBeUndefined()
  })

  it('uploads and deletes documents without a token, with the kind and target in the query', async () => {
    const seen: string[] = []
    server.use(
      http.post(`${BASE}/v1/api/catalogue/cases/i/documents`, ({ request }) => (seen.push(`POST ${new URL(request.url).search} ${request.headers.get('Authorization')}`), new HttpResponse(null, { status: 204 }))),
      http.delete(`${BASE}/v1/api/catalogue/cases/i/documents`, ({ request }) => (seen.push(`DELETE ${new URL(request.url).search}`), new HttpResponse(null, { status: 204 }))),
    )
    await adminApi.storeDocument(client(), 'i', 'character', 'c1', new File(['x'], 'a.png', { type: 'image/png' }))
    await adminApi.deleteDocument(client(), 'i', 'cover')
    expect(seen).toEqual(['POST ?kind=character&targetId=c1 null', 'DELETE ?kind=cover'])
  })

  it('turns an error body into an AdminApiError with its code', async () => {
    server.use(
      http.post(`${BASE}/v1/api/catalogue/cases/i/publish`, () => HttpResponse.json({ code: 'CATALOGUE_CASE_NOT_FOUND' }, { status: 404 })),
      http.delete(`${BASE}/v1/api/catalogue/cases/i`, () => new HttpResponse('boom', { status: 500 })),
    )
    await expect(adminApi.publish(client(), 'i')).rejects.toMatchObject({ status: 404, code: 'CATALOGUE_CASE_NOT_FOUND' })
    await expect(adminApi.remove(client(), 'i')).rejects.toMatchObject({ status: 500, code: 'UNKNOWN' })
  })

  it('reports a network failure with status 0 and logs it', async () => {
    server.use(http.get(`${BASE}/v1/api/catalogue/cases`, () => HttpResponse.error()))
    const c = client()
    await expect(adminApi.list(c)).rejects.toMatchObject({ status: 0, code: 'NETWORK' })
    expect(c.log).toHaveBeenCalledWith(expect.objectContaining({ status: 0, ok: false }))
  })
})

describe('ping', () => {
  it('is up for any HTTP answer and down when the request fails', async () => {
    server.use(http.get(`${BASE}/v1/api/catalogue/cases`, () => new HttpResponse(null, { status: 401 })))
    expect(await ping(BASE)).toBe(true)
    server.use(http.get(`${BASE}/v1/api/catalogue/cases`, () => HttpResponse.error()))
    expect(await ping(BASE)).toBe(false)
  })
})
