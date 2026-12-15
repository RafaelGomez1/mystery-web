import { AUTH0, E2E_ORIGIN } from '../playwright.config'
import { fakeAuth0 } from './support/auth'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { FULL_LEAD, signInAsLead } from './support/lead'

test.describe('lead sign-in', () => {
  test('the sign-in screen offers Google and is accessible', async ({ app }) => {
    await app.goto('/signin')
    await expect(app.getByRole('heading', { level: 1, name: 'Identifíquese' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Continuar con Google' })).toBeEnabled()
    await expectHealthyLayout(app)
  })

  test('lead signs in through the Auth0 round trip and sees their cases', async ({ leadApp, backend }) => {
    await expect(leadApp.getByRole('heading', { name: 'El último tren a Chamartín' })).toBeVisible()
    await expect(leadApp.getByRole('button', { name: 'Cuenta de Lucía' })).toBeVisible()
    expect(backend.calls.some((c) => c.method === 'POST' && c.path === '/v1/api/users')).toBe(true)
    expect(backend.calls.find((c) => c.path === '/v1/api/cases')?.auth).toMatch(/^Bearer /)
  })

  test('signing out returns to the sign-in screen', async ({ app }) => {
    await app.route(`https://${AUTH0.domain}/v2/logout*`, async (route) => {
      const back = new URL(route.request().url()).searchParams.get('returnTo') ?? `${E2E_ORIGIN}/signin`
      // WebKit refuses a faked redirect: a tiny page that moves on does the same job everywhere.
      await route.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(back)})</script>` })
    })
    await signInAsLead(app)
    await app.getByRole('button', { name: /^Cuenta de / }).click()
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
    await expect(app.getByRole('heading', { level: 1, name: 'Mis casos' })).toBeVisible()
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
    await expect(app.getByRole('heading', { level: 1, name: 'Mis casos' })).toBeVisible()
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
    await expect(app.getByRole('heading', { name: 'Caso fuera de tu jurisdicción' })).toBeVisible()
    await app.getByRole('link', { name: 'Ir a tus casos' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Mis casos' })).toBeVisible()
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
    const error = app.getByRole('alert').filter({ hasText: 'No te tenemos fichado. Prueba otra vez.' })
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
    await expect(app.getByRole('heading', { name: 'No hay mesa libre' })).toBeVisible()
    await expectHealthyLayout(app)

    backend.failures['POST /v1/api/users'] = undefined
    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Mis casos' })).toBeVisible()
  })

  test('an account without a verified email gets its own message', async ({ app, backend }) => {
    backend.failures['POST /v1/api/users'] = { status: 400, code: 'MISSING_EMAIL' }
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    await expect(app.getByRole('heading', { name: 'Sin correo verificado, no hay ficha' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
  })
})
