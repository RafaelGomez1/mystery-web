import { AUTH0, E2E_ORIGIN } from '../playwright.config'
import { fakeAuth0 } from './support/auth'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { FULL_LEAD, signInAsLead } from './support/lead'

test.describe('lead sign-in', () => {
  test('the sign-in screen offers Google and is accessible', async ({ app }) => {
    await app.goto('/signin')
    await expect(app.getByRole('heading', { level: 1, name: 'Abre el expediente' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Continuar con Google' })).toBeEnabled()
    await expectHealthyLayout(app)
  })

  test('lead signs in through the Auth0 round trip and sees their cases', async ({ leadApp, backend }) => {
    await expect(leadApp.getByText('El último tren a Chamartín')).toBeVisible()
    await expect(leadApp.getByText('Lucía')).toBeVisible()
    expect(backend.calls.some((c) => c.method === 'POST' && c.path === '/v1/api/users')).toBe(true)
    expect(backend.calls.find((c) => c.path === '/v1/api/cases')?.auth).toMatch(/^Bearer /)
  })

  test('signing out returns to the sign-in screen', async ({ app }) => {
    await app.route(`https://${AUTH0.domain}/v2/logout*`, async (route) => {
      const back = new URL(route.request().url()).searchParams.get('returnTo') ?? `${E2E_ORIGIN}/signin`
      await route.fulfill({ status: 302, headers: { location: back } })
    })
    await signInAsLead(app)
    await app.getByRole('button', { name: 'Cerrar sesión' }).click()
    await app.waitForURL('**/signin')
    await expect(app.getByRole('button', { name: 'Continuar con Google' })).toBeVisible()
  })
})

test.describe('signed-out access', () => {
  test('/lead goes straight to SSO and comes back, without stopping on /signin', async ({ app }) => {
    const urls: string[] = []
    app.on('framenavigated', (f) => f === app.mainFrame() && urls.push(new URL(f.url()).pathname))
    await app.goto('/lead')
    await expect(app.getByRole('heading', { level: 1, name: 'Tus casos' })).toBeVisible()
    expect(urls).not.toContain('/signin')
  })

  test('a refresh stays signed in: no sign-in screen, no new authorize round trip', async ({ app }) => {
    await signInAsLead(app)
    let authorizeRequests = 0
    app.on('request', (r) => {
      if (r.url().startsWith(`https://${AUTH0.domain}/authorize`)) authorizeRequests += 1
    })
    const urls: string[] = []
    app.on('framenavigated', (f) => f === app.mainFrame() && urls.push(new URL(f.url()).pathname))
    const started = Date.now()
    await app.reload()
    await expect(app.getByRole('heading', { level: 1, name: 'Tus casos' })).toBeVisible()
    expect(Date.now() - started).toBeLessThan(3000)
    expect(urls).not.toContain('/signin')
    expect(authorizeRequests).toBe(0)
  })

  test('the root path ends up on /signin', async ({ app }) => {
    await app.goto('/')
    await app.waitForURL('**/signin')
  })

  test('after signing in, the lead returns to the page they asked for', async ({ app }) => {
    // No seat exists for this id in the browser, so the desk answers with its "can't access" screen.
    await app.goto('/lead/00000000-0000-4000-8000-000000000000')
    await app.waitForURL('**/lead/00000000-0000-4000-8000-000000000000')
    await expect(app.getByRole('heading', { name: 'No podemos acceder a esta investigación' })).toBeVisible()
    await app.getByRole('link', { name: 'Ir a tus casos' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Tus casos' })).toBeVisible()
  })
})

test.describe('sign-in failures', () => {
  test('a failed token exchange shows the error and lets the lead retry', async ({ app }) => {
    await fakeAuth0(app, FULL_LEAD, { failToken: true })
    let tokenRequests = 0
    app.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/oauth/token')) tokenRequests += 1
    })

    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    const error = app.getByRole('alert').filter({ hasText: 'No hemos podido iniciar sesión. Inténtalo de nuevo.' })
    await expect(error).toBeVisible()
    await expect(app).toHaveURL(/\/callback/)
    await expectHealthyLayout(app)

    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect.poll(() => tokenRequests).toBeGreaterThanOrEqual(2)
    await expect(error).toBeVisible()
  })

  test('a registration failure keeps the lead out of the app and can be retried', async ({ app, backend }) => {
    backend.failures['POST /v1/api/users'] = { status: 500, code: 'BOOM' }
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    await expect(app.getByRole('heading', { name: 'No hemos podido preparar tu mesa' })).toBeVisible()
    await expectHealthyLayout(app)

    backend.failures['POST /v1/api/users'] = undefined
    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Tus casos' })).toBeVisible()
  })

  test('an account without a verified email gets its own message', async ({ app, backend }) => {
    backend.failures['POST /v1/api/users'] = { status: 400, code: 'MISSING_EMAIL' }
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    await expect(app.getByRole('heading', { name: 'Tu cuenta de Google no tiene un correo verificado' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
  })
})
