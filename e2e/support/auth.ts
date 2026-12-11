import type { Page } from '@playwright/test'
import { AUTH0 } from '../../playwright.config'

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
/** Unsigned JWT-shaped string: auth0-spa-js checks claims, not the signature. */
const jwt = (claims: object) => `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64(claims)}.sig`

export type TestUser = { sub: string; given_name: string; email: string; permissions: string[] }
export const LEAD_USER: TestUser = {
  sub: 'auth0|e2e-lead',
  given_name: 'Lucía',
  email: 'lead@example.com',
  permissions: [],
}

/**
 * Plays the Auth0 tenant: the real AuthProvider code runs (authorize redirect, code exchange, nonce check),
 * only the tenant's two endpoints are answered here. `/authorize` bounces straight back to /callback.
 */
export async function fakeAuth0(page: Page, user: TestUser = LEAD_USER, opts: { failToken?: boolean } = {}) {
  let nonce = ''
  await page.route(`https://${AUTH0.domain}/authorize*`, async (route) => {
    const url = new URL(route.request().url())
    nonce = url.searchParams.get('nonce') ?? ''
    const back = new URL(url.searchParams.get('redirect_uri') ?? '')
    back.searchParams.set('code', 'e2e-code')
    back.searchParams.set('state', url.searchParams.get('state') ?? '')
    // A page that sends itself back, not a 302: Playwright's WebKit refuses to fulfill a navigation with a redirect.
    await route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><script>location.replace(${JSON.stringify(back.toString())})</script>`,
    })
  })
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
  }
  await page.route(`https://${AUTH0.domain}/oauth/token`, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors })
      return
    }
    if (opts.failToken) {
      await route.fulfill({ status: 400, json: { error: 'invalid_grant', error_description: 'bad code' }, headers: cors })
      return
    }
    const now = Math.floor(Date.now() / 1000)
    const idToken = jwt({
      iss: `https://${AUTH0.domain}/`,
      aud: AUTH0.clientId,
      sub: user.sub,
      given_name: user.given_name,
      email: user.email,
      nonce,
      iat: now,
      exp: now + 3600,
    })
    await route.fulfill({
      json: {
        access_token: jwt({ sub: user.sub, aud: AUTH0.audience, permissions: user.permissions, exp: now + 3600 }),
        id_token: idToken,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'openid profile email offline_access',
      },
      headers: cors,
    })
  })
}
