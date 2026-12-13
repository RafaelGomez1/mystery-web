import { AUTH0 } from '../playwright.config'
import { DISPLAY_CODE, INVESTIGATION_ID, INVITE_CODE } from './support/backend'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { CASE_TITLE, openCase, signInAsLead, skipBriefing } from './support/lead'
import { joinDisplay } from './support/seats'

const NETWORK = 'Se ha cortado la línea. Comprueba tu conexión.'
const SLOW = { timeout: 20_000 } // the case list retries three times with backoff before it shows the error

test.describe('routing', () => {
  test('an unknown path shows the 404 page with a way back', async ({ app }) => {
    await app.goto('/esto/no/existe')
    await expect(app.getByRole('heading', { name: 'Pista falsa' })).toBeVisible()
    await expect(app.getByText('Aquí no hay nada que ver.')).toBeVisible()
    await expectHealthyLayout(app)

    // Signed out, "home" is /lead, which goes straight through SSO (see lead-auth.spec) and lands on the cases.
    await app.getByRole('link', { name: 'Volver al inicio' }).click()
    await expect(app).toHaveURL(/\/lead$/)
    await expect(app.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
  })

  test('signed in, the way back from the 404 page is the case list', async ({ leadApp }) => {
    await expect(leadApp.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
    // Client-side navigation: a reload would drop the in-memory Auth0 session.
    await leadApp.evaluate(() => {
      window.history.pushState({}, '', '/no-existe')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(leadApp.getByRole('heading', { name: 'Pista falsa' })).toBeVisible()
    await leadApp.getByRole('link', { name: 'Volver al inicio' }).click()
    await expect(leadApp).toHaveURL(/\/lead$/)
    await expect(leadApp.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
  })

  test('/ redirects to /lead and, signed out, on to /signin', async ({ app }) => {
    const visited: string[] = []
    app.on('framenavigated', (frame) => {
      if (frame === app.mainFrame()) visited.push(new URL(frame.url()).pathname)
    })
    await app.goto('/')
    await expect(app).toHaveURL(/\/signin$/)
    await expect(app.getByRole('button', { name: 'Continuar con Google' })).toBeVisible()
    // React Router replaces history in place, so the document only ever loaded "/".
    expect(visited[0]).toBe('/')
  })
})

test.describe('language', () => {
  test('the interface is in Spanish', async ({ app }) => {
    await app.goto('/signin')
    await expect(app.locator('html')).toHaveAttribute('lang', 'es')
    await expect(app.getByRole('heading', { name: 'Identifíquese' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Continuar con Google' })).toBeVisible()

    await app.goto('/join')
    await expect(app.getByRole('heading', { name: 'Preséntate en comisaría' })).toBeVisible()
    await expect(app.locator('html')).toHaveAttribute('lang', 'es')
  })

  test('the lead screens are in Spanish too', async ({ leadApp }) => {
    await expect(leadApp.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
    await expect(leadApp.getByRole('button', { name: 'Abrir expediente: El último tren a Chamartín' })).toBeVisible()
    await expect(leadApp.getByText(/21 de noviembre de 2026/)).toBeVisible()
  })
})

test.describe('API errors', () => {
  test('a failing case list shows the mapped message and Retry recovers', async ({ app, backend }) => {
    backend.failures['GET /v1/api/cases'] = { status: 403, code: 'FORBIDDEN' }
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    await app.waitForURL('**/lead')

    const alert = app.getByRole('alert')
    await expect(alert.getByRole('heading', { name: 'El archivo está precintado' })).toBeVisible(SLOW)
    await expect(alert.getByText('No tienes rango para esto.')).toBeVisible()
    await expectHealthyLayout(app)

    backend.failures['GET /v1/api/cases'] = undefined
    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect(app.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
    await expect(app.getByRole('heading', { name: 'El último tren a Chamartín' })).toBeVisible()
  })

  test('an unknown error code falls back to the generic message', async ({ app, backend }) => {
    backend.failures['GET /v1/api/cases'] = { status: 500, code: 'SOMETHING_NEW' }
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    await expect(app.getByRole('alert').getByText('Algo no cuadra. Prueba otra vez.')).toBeVisible(SLOW)
  })

  test('a network failure maps to the NETWORK message', async ({ app }) => {
    await app.route('**/v1/api/cases', (route) => route.abort('failed'))
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    await expect(app.getByRole('alert').getByText(NETWORK)).toBeVisible(SLOW)
  })

  test('a network failure while joining as a detective says so', async ({ app }) => {
    await app.route('**/v1/api/investigations/members/detective', (route) => route.abort('failed'))
    await app.goto('/join')
    await app.getByLabel('Código del pase').fill(INVITE_CODE)
    await app.getByRole('button', { name: 'Entrar' }).click()
    await expect(app.getByText(NETWORK)).toBeVisible()
  })

  test('401 on the Lead registration re-logs in once, then stops instead of looping', async ({ app, backend }) => {
    const authorizeRequests: string[] = []
    app.on('request', (request) => {
      const url = new URL(request.url())
      if (url.hostname === AUTH0.domain && url.pathname === '/authorize') authorizeRequests.push(request.url())
    })
    backend.failures['POST /v1/api/users'] = { status: 401, code: 'UNAUTHORIZED' }

    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()

    // First 401 -> one automatic sign-in; the second 401 shows the error panel.
    const failed = app.getByRole('alert').getByRole('heading', { name: 'No hay mesa libre' })
    await expect(failed).toBeVisible(SLOW)
    await expect(app).toHaveURL(/\/lead$/)
    expect(authorizeRequests).toHaveLength(2) // the click, plus exactly one automatic re-login
    expect(backend.calls.filter((c) => c.path === '/v1/api/users')).toHaveLength(2)

    await expect(app.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()

    // Once the API accepts the user again, Retry gets in and the re-login allowance is restored.
    backend.failures['POST /v1/api/users'] = undefined
    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect(app.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
    expect(await app.evaluate(() => sessionStorage.getItem('mystery.relogin'))).toBeNull()
  })
})

test.describe('join codes', () => {
  test('an invalid invite code is refused with one generic message', async ({ app, backend }) => {
    await app.goto('/join')
    const code = app.getByLabel('Código del pase')
    await expect(app.getByRole('button', { name: 'Entrar' })).toBeDisabled()
    await code.fill('codigo-que-no-vale')
    await app.getByRole('button', { name: 'Entrar' }).click()

    await expect(app.getByRole('alert').getByText('Pase no válido. Pide otro al inspector.')).toBeVisible()
    await expect(code).toHaveAttribute('aria-invalid', 'true')
    await expect(code).toBeFocused()
    await expect(app).toHaveURL(/\/join$/)
    expect(backend.calls.filter((c) => c.path.endsWith('/members/detective'))).toHaveLength(1)
    await expectHealthyLayout(app)

    // Editing the code clears the error.
    await code.fill(INVITE_CODE.slice(0, 5))
    await expect(code).not.toHaveAttribute('aria-invalid', 'true')
  })

  test('an invalid display code is refused; a short code cannot be submitted', async ({ app, backend }) => {
    await app.goto('/display/join')
    const code = app.getByLabel('Código del tablero')
    await code.fill('1234')
    await expect(app.getByRole('button', { name: 'Entrar' })).toBeDisabled()
    expect(backend.calls.filter((c) => c.path.endsWith('/members/display'))).toHaveLength(0)

    await code.fill('99999999') // eight digits submit by themselves
    await expect(
      app.getByRole('alert').getByText('Código sin caso abierto. Compruébalo.'),
    ).toBeVisible()
    await expect(code).toHaveAttribute('aria-invalid', 'true')
    await expect(app).toHaveURL(/\/display\/join$/)
    await expectHealthyLayout(app)
  })

  test('a network failure while opening the display says so', async ({ app }) => {
    await app.route('**/v1/api/investigations/members/display', (route) => route.abort('failed'))
    await app.goto('/display/join')
    await app.getByLabel('Código del tablero').fill(DISPLAY_CODE)
    await expect(app.getByRole('alert').getByText('Se ha cortado la línea. Prueba otra vez.')).toBeVisible()
  })
})

test.describe('replayed events', () => {
  test('on the wall a replayed event refreshes the state without a takeover', async ({ app, backend }) => {
    await app.goto('/display/join')
    await app.getByLabel('Código del tablero').fill(DISPLAY_CODE)
    await app.getByRole('button', { name: 'Seguir sin sonido' }).click()
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
    await expect(app.getByText('En directo')).toBeVisible() // the stream is open: events can be pushed

    backend.stage = 1
    await backend.emit('stage.unlocked', {}, true)
    await expect(app.getByRole('heading', { name: 'El andén vacío' })).toBeVisible()
    await expect(app.getByText('Etapa 2 de 3')).toBeVisible()
    await expect(app.getByRole('tab', { name: 'Corcho', selected: true })).toBeVisible()

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', {}, true)
    await expect(app.getByText('Pistas: 1 de 1')).toBeVisible()
    // The state moved, yet the room was not interrupted.
    await expect(app.getByRole('button', { name: 'Cerrar' })).toHaveCount(0)
    await expect(app.getByRole('tab', { name: 'Corcho', selected: true })).toBeVisible()
  })

  test('on a phone a replayed event refreshes the case without an announcement', async ({ app, backend }) => {
    await app.goto('/join')
    await app.getByLabel('Código del pase').fill(INVITE_CODE)
    await app.getByRole('button', { name: 'Entrar' }).click()
    await app.getByRole('button', { name: 'Abrir el expediente' }).click()
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByText('En directo')).toBeVisible()
    await expect(app.getByText('Mira la hora del registro.')).toHaveCount(0)

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', {}, true)
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
    await expect(app.getByText('Nueva pista revelada.')).toHaveCount(0)

    // Control: a live event of the same kind is announced.
    backend.revealedHints = 2
    await backend.emit('stage.hintRevealed', {})
    await expect(app.getByText('La cabina estaba junto al andén.')).toBeVisible()
    await expect(app.getByText('Nueva pista revelada.')).toBeAttached()
  })
})

test.describe('lazy chunks', () => {
  const scripts = (page: import('@playwright/test').Page) => {
    const urls: string[] = []
    page.on('request', (request) => {
      if (request.resourceType() === 'script') urls.push(new URL(request.url()).pathname)
    })
    return urls
  }
  const lead = /\/assets\/(CaseList|Desk)-/
  const other = /\/assets\/(DisplayJoin|DisplayLive|DetectiveJoin|DetectiveLive)-/

  test('opening /join does not download the Lead or Display chunks', async ({ app }) => {
    const urls = scripts(app)
    await app.goto('/join')
    await expect(app.getByRole('heading', { name: 'Preséntate en comisaría' })).toBeVisible()
    expect(urls.filter((u) => /\/assets\//.test(u)).length).toBeGreaterThan(0) // the listener really sees the bundle
    expect(urls.filter((u) => /\/assets\/DetectiveJoin-/.test(u))).not.toHaveLength(0)
    expect(urls.filter((u) => lead.test(u) || /\/assets\/Display(Join|Live)-/.test(u))).toEqual([])
  })

  test('opening /display/join does not download the Lead or Detective chunks', async ({ app }) => {
    const urls = scripts(app)
    await app.goto('/display/join')
    await expect(app.getByRole('heading', { name: 'Conectar el tablero' })).toBeVisible()
    expect(urls.filter((u) => /\/assets\/DisplayJoin-/.test(u))).not.toHaveLength(0)
    expect(urls.filter((u) => lead.test(u) || /\/assets\/Detective(Join|Live)-/.test(u))).toEqual([])
  })

  test('signing in as the Lead loads the Lead chunk and none of the seat screens', async ({ app }) => {
    const urls = scripts(app)
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    await expect(app.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
    expect(urls.filter((u) => /\/assets\/CaseList-/.test(u))).not.toHaveLength(0)
    expect(urls.filter((u) => other.test(u))).toEqual([])
  })
})

test.describe('one browser, several seats', () => {
  test('the Lead and the Display of one investigation keep their own seats and each read says which one it acts as', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    await expect(app).toHaveURL(new RegExp(`/lead/${INVESTIGATION_ID}$`))
    await joinDisplay(app)

    // Back to the Lead's desk in the same browser: the Display seat did not replace it.
    await app.goto(`/lead/${INVESTIGATION_ID}`)
    await skipBriefing(app)
    await expect(app.getByText(CASE_TITLE).first()).toBeVisible()
    await expect(app.getByRole('button', { name: 'Volver a intentarlo' })).toHaveCount(0)

    // Every read across the three page loads, as the fake API saw it (the browser's resource timeline resets on each load).
    const reads = (path: RegExp, seat: string) => backend.calls.some((c) => c.method === 'GET' && path.test(c.path) && c.seat === seat)
    expect(reads(/\/investigations\/[^/]+\/members$/, 'lead')).toBe(true)
    expect(reads(/\/investigations\/[^/]+$/, 'display')).toBe(true)
    expect(reads(/\/investigations\/[^/]+$/, 'lead')).toBe(true)
  })
})
