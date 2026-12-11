import { expectHealthyLayout } from './support/checks'
import { CASE_ID, INVESTIGATION_ID } from './support/backend'
import { expect, test } from './support/fixtures'
import { CASE_TITLE, openCase, signInAsLead } from './support/lead'

test.describe('case list', () => {
  test('shows the lead\'s cases', async ({ app }) => {
    await signInAsLead(app)
    await expect(app.getByRole('heading', { level: 2, name: CASE_TITLE })).toBeVisible()
    await expect(app.getByRole('heading', { level: 2, name: 'Veneno en el Teatro Real' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Abrir expediente' })).toHaveCount(2)
    await expectHealthyLayout(app)
  })

  test('opening a case creates the investigation with the Bearer token and lands on its desk', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    await expect(app).toHaveURL(new RegExp(`/lead/${INVESTIGATION_ID}$`))

    const create = backend.calls.find((c) => c.method === 'POST' && c.path === '/v1/api/investigations')
    expect(create?.auth).toMatch(/^Bearer /)
    expect(create?.body).toEqual({ caseId: CASE_ID })
    const register = backend.calls.find((c) => c.method === 'POST' && c.path === `/v1/api/investigations/${INVESTIGATION_ID}/members/lead`)
    expect(register?.auth).toMatch(/^Bearer /)

    await expect(app.getByText(CASE_TITLE).first()).toBeVisible()
    // The desk shows the display code the API returned (spoken form, one digit per word).
    await expect(app.getByText('0 4 8 1 7 3 5 2')).toBeAttached()
  })

  test('opening the second case sends that case id', async ({ app, backend }) => {
    await signInAsLead(app)
    await app.getByRole('button', { name: 'Abrir expediente: Veneno en el Teatro Real' }).click()
    await app.waitForURL(`**/lead/${INVESTIGATION_ID}`)
    const create = backend.calls.find((c) => c.method === 'POST' && c.path === '/v1/api/investigations')
    expect(create?.body).toEqual({ caseId: '2c1e7cde-ccfe-4c3e-8c6e-bc9e0cce5cfe' })
  })

  test('a failed open shows the mapped message and can be retried', async ({ app, backend }) => {
    await signInAsLead(app)
    backend.failures['POST /v1/api/investigations'] = { status: 409, code: 'CASE_WITHOUT_STAGES' }
    await app.getByRole('button', { name: `Abrir expediente: ${CASE_TITLE}` }).click()

    const alert = app.getByRole('alert').filter({ hasText: 'No hemos podido abrir ese expediente' })
    await expect(alert).toContainText('Este caso aún no tiene etapas y no se puede abrir.')
    await expect(app).toHaveURL(/\/lead$/)
    await expect(app.getByRole('button', { name: `Abrir expediente: ${CASE_TITLE}` })).toBeEnabled()
    await expectHealthyLayout(app)

    backend.failures['POST /v1/api/investigations'] = undefined
    await openCase(app)
  })

  test('an unknown error code falls back to the generic message', async ({ app, backend }) => {
    await signInAsLead(app)
    backend.failures['POST /v1/api/investigations'] = { status: 500, code: 'SOMETHING_NEW' }
    await app.getByRole('button', { name: `Abrir expediente: ${CASE_TITLE}` }).click()
    await expect(app.getByRole('alert').filter({ hasText: 'No hemos podido abrir ese expediente' })).toContainText(
      'Algo ha fallado. Inténtalo de nuevo.',
    )
  })

  test('a failed case list can be retried', async ({ app, backend }) => {
    backend.failures['GET /v1/api/cases'] = { status: 500, code: 'BOOM' }
    await app.goto('/signin')
    await app.getByRole('button', { name: 'Continuar con Google' }).click()
    // The query client retries three times with back-off before it gives up.
    await expect(app.getByRole('heading', { name: 'No hemos podido abrir el archivo' })).toBeVisible({ timeout: 20_000 })
    await expectHealthyLayout(app)

    backend.failures['GET /v1/api/cases'] = undefined
    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect(app.getByRole('heading', { level: 2, name: CASE_TITLE })).toBeVisible()
  })

  test('the brand link in the header goes back to the case list from the desk', async ({ app }) => {
    await signInAsLead(app)
    await openCase(app)
    await app.getByRole('link', { name: 'Mystery' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Mis casos' })).toBeVisible()
  })

  test('browses the catalogue, buys a case and opens it', async ({ app, backend }) => {
    await signInAsLead(app)
    await app.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Catálogo' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Catálogo' })).toBeVisible()
    await expectHealthyLayout(app)
    await app.getByRole('link', { name: 'Niebla en el puerto' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Niebla en el puerto' })).toBeVisible()
    await expectHealthyLayout(app)
    await app.getByRole('button', { name: 'Comprar', exact: true }).click()
    await app.getByRole('dialog').getByRole('button', { name: /Comprar por 16,99/ }).click()
    await expect(app.getByRole('button', { name: 'Abrir expediente' })).toBeFocused()
    expect(backend.bought).toEqual(['NBLA0451'])
    await app.getByRole('button', { name: 'Abrir expediente' }).click()
    await expect(app).toHaveURL(new RegExp(`/lead/${INVESTIGATION_ID}$`))
  })
})
