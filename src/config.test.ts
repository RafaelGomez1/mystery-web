import { afterEach, describe, expect, it, vi } from 'vitest'

async function load(env: Record<string, string> = {}) {
  vi.unstubAllEnvs()
  for (const k of [
    'VITE_AUTH0_DOMAIN',
    'VITE_AUTH0_CLIENT_ID',
    'VITE_AUTH0_AUDIENCE',
    'VITE_API_BASE_URL',
    'VITE_PUBLIC_APP_URL',
    'VITE_PREVIEW_MOCK',
  ]) {
    vi.stubEnv(k, undefined as unknown as string)
  }
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  vi.resetModules()
  return import('./config')
}

describe('config', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('uses safe defaults when nothing is configured', async () => {
    const { config, authConfigured, APP_NAME } = await load()
    expect(APP_NAME).toBe('Kulprits')
    expect(config.auth0Domain).toBe('')
    expect(config.auth0ClientId).toBe('')
    expect(config.auth0Audience).toBe('')
    expect(config.apiBaseUrl).toBe('http://localhost:8080')
    expect(config.previewMock).toBe(false)
    expect(config.publicAppUrl).toBe(window.location.origin)
    expect(authConfigured).toBe(false)
  })

  it('reads env values', async () => {
    const { config, authConfigured } = await load({
      VITE_AUTH0_DOMAIN: 'example.invalid',
      VITE_AUTH0_CLIENT_ID: 'client-fake',
      VITE_AUTH0_AUDIENCE: 'aud-fake',
      VITE_API_BASE_URL: 'http://api.invalid',
      VITE_PUBLIC_APP_URL: 'http://app.invalid',
    })
    expect(config).toMatchObject({
      auth0Domain: 'example.invalid',
      auth0ClientId: 'client-fake',
      auth0Audience: 'aud-fake',
      apiBaseUrl: 'http://api.invalid',
      publicAppUrl: 'http://app.invalid',
    })
    expect(authConfigured).toBe(true)
  })

  it('is not configured when any Auth0 value is missing', async () => {
    const { authConfigured } = await load({ VITE_AUTH0_DOMAIN: 'd', VITE_AUTH0_CLIENT_ID: 'c' })
    expect(authConfigured).toBe(false)
  })

  it('enables preview mock and counts as configured', async () => {
    const { config, authConfigured } = await load({ VITE_PREVIEW_MOCK: 'true' })
    expect(config.previewMock).toBe(true)
    expect(authConfigured).toBe(true)
  })

  it('only the exact string "true" enables preview mock', async () => {
    expect((await load({ VITE_PREVIEW_MOCK: '1' })).config.previewMock).toBe(false)
  })

  it('ignores preview mock in production mode', async () => {
    vi.stubEnv('MODE', 'production')
    vi.stubEnv('VITE_PREVIEW_MOCK', 'true')
    vi.resetModules()
    const { config, authConfigured } = await import('./config')
    expect(config.previewMock).toBe(false)
    expect(authConfigured).toBe(false)
  })

  it('falls back to an empty public url without a window', async () => {
    vi.unstubAllEnvs()
    vi.stubEnv('VITE_PUBLIC_APP_URL', undefined as unknown as string)
    vi.stubGlobal('window', undefined)
    vi.resetModules()
    try {
      const { config } = await import('./config')
      expect(config.publicAppUrl).toBe('')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
