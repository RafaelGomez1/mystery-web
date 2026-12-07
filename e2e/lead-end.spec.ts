import type { Page } from '@playwright/test'
import { INVESTIGATION_ID, type FakeBackend } from './support/backend'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { callsTo, dialog, openCase, openSection, serveCanceledState, signInAsLead } from './support/lead'

/** Opens the desk at the final stage ("¿Quién fue?"). */
async function openFinalStage(page: Page, backend: FakeBackend) {
  await signInAsLead(page)
  backend.stage = 2
  await openCase(page)
  await expect(page.getByText('Etapa 3 de 3')).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(3)
}

/** Picks a suspect and confirms the accusation. */
async function accuse(page: Page, name: string) {
  await page.getByRole('radio', { name }).check()
  await page.getByRole('button', { name: `Acusar a ${name}` }).click()
  const confirm = dialog(page, `¿Acusar a ${name}?`)
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: 'Sí, acusar' }).click()
}

test.describe('accusation', () => {
  test('the accuse button needs a suspect and a confirmation', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await expect(app.getByText('Te quedan 3 intentos', { exact: true })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Elige a un sospechoso' })).toBeDisabled()

    await app.getByRole('radio', { name: 'Elvira Montes' }).check()
    await app.getByRole('button', { name: 'Acusar a Elvira Montes' }).click()
    const confirm = dialog(app, '¿Acusar a Elvira Montes?')
    await confirm.getByRole('button', { name: 'Cancelar' }).click()
    await expect(confirm).toBeHidden()
    expect(callsTo(backend, 'POST', /\/solve$/)).toHaveLength(0)
    await expect(app.getByText('Te quedan 3 intentos', { exact: true })).toBeVisible()
  })

  test('wrong accusations spend attempts until the case ends unsolved', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await expectHealthyLayout(app)

    await accuse(app, 'Elvira Montes')
    await expect(app.getByText('Elvira Montes no es el culpable. Te quedan 2 intentos.')).toBeVisible()
    await expect(app.getByText('Te quedan 2 intentos', { exact: true })).toBeVisible()

    await accuse(app, 'Ramón el revisor')
    await expect(app.getByText('Ramón el revisor no es el culpable. Te queda 1 intento.')).toBeVisible()
    await expect(app.getByText('Te queda 1 intento', { exact: true })).toBeVisible()

    await accuse(app, 'Elvira Montes')
    await expect(app.getByRole('heading', { level: 1, name: 'Caso sin resolver' })).toBeVisible()
    await expect(app.getByText('Se han gastado los 3 intentos.')).toBeVisible()
    await expect(app.getByRole('link', { name: 'Ir a tus casos' })).toBeVisible()
    await expectHealthyLayout(app)

    const solves = callsTo(backend, 'POST', /\/solve$/)
    expect(solves.map((c) => c.body)).toEqual([{ characterId: 'c1' }, { characterId: 'c2' }, { characterId: 'c1' }])
    expect(solves[0].auth).toMatch(/^Bearer /)
  })

  test('the right suspect on the final stage solves the case', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await accuse(app, 'Don Aurelio')
    await expect(app.getByRole('heading', { level: 1, name: '¡Caso resuelto!' })).toBeVisible()
    await expect(app.getByText('Habéis señalado al culpable.')).toBeVisible()
    await expectHealthyLayout(app)
    expect(callsTo(backend, 'POST', /\/solve$/).map((c) => c.body)).toEqual([{ characterId: 'c3' }])

    await app.getByRole('link', { name: 'Ir a tus casos' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Tus casos' })).toBeVisible()
  })

  test('a failed accusation shows the mapped message', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    backend.failures[`POST /v1/api/investigations/${INVESTIGATION_ID}/solve`] = { status: 409, code: 'INVESTIGATION_ALREADY_FINISHED' }
    await accuse(app, 'Elvira Montes')
    const alert = app.getByRole('alert').filter({ hasText: 'No se ha podido enviar la acusación' })
    await expect(alert).toContainText('Esta investigación ya ha terminado.')
  })

  test('the accusation.succeeded event shows the solved screen', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await expect(app.getByText('En directo')).toBeVisible()
    backend.status = 'FINISHED'
    await backend.emit('accusation.succeeded', {})
    await expect(app.getByRole('heading', { level: 1, name: '¡Caso resuelto!' })).toBeVisible()
  })
})

test.describe('abandoning', () => {
  test('confirming abandons the investigation and shows the canceled screen', async ({ app, backend }) => {
    await serveCanceledState(app, backend)
    await signInAsLead(app)
    await openCase(app)
    await openSection(app, 'Sala')
    await app.getByRole('button', { name: 'Abandonar la investigación' }).click()
    const confirm = dialog(app, '¿Abandonar la investigación?')
    await expect(confirm).toContainText('No se puede deshacer')
    expect(callsTo(backend, 'POST', /\/abandon$/)).toHaveLength(0)
    await confirm.getByRole('button', { name: 'Abandonar', exact: true }).click()

    await expect(app.getByRole('heading', { level: 1, name: 'Investigación abandonada' })).toBeVisible()
    await expect(app.getByText('Has cerrado este expediente.')).toBeVisible()
    const calls = callsTo(backend, 'POST', /\/abandon$/)
    expect(calls).toHaveLength(1)
    expect(calls[0].auth).toMatch(/^Bearer /)
    await expectHealthyLayout(app)

    await app.getByRole('link', { name: 'Ir a tus casos' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Tus casos' })).toBeVisible()
    // The same case can be opened again from the list.
    backend.status = 'ONGOING'
    await openCase(app)
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
  })

  test('cancelling the dialog keeps the case', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    await openSection(app, 'Sala')
    await app.getByRole('button', { name: 'Abandonar la investigación' }).click()
    const confirm = dialog(app, '¿Abandonar la investigación?')
    await confirm.getByRole('button', { name: 'Cancelar' }).click()
    await expect(confirm).toBeHidden()
    await expect(app.getByRole('button', { name: 'Abandonar la investigación' })).toBeEnabled()
    expect(callsTo(backend, 'POST', /\/abandon$/)).toHaveLength(0)
  })

  test('Escape closes the dialog without abandoning', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    await openSection(app, 'Sala')
    await app.getByRole('button', { name: 'Abandonar la investigación' }).click()
    const confirm = dialog(app, '¿Abandonar la investigación?')
    await expect(confirm).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    expect(callsTo(backend, 'POST', /\/abandon$/)).toHaveLength(0)
  })

  test('an abandon failure shows the mapped message and keeps the desk', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    backend.failures[`POST /v1/api/investigations/${INVESTIGATION_ID}/abandon`] = { status: 409, code: 'INVESTIGATION_ALREADY_FINISHED' }
    await openSection(app, 'Sala')
    await app.getByRole('button', { name: 'Abandonar la investigación' }).click()
    await dialog(app, '¿Abandonar la investigación?').getByRole('button', { name: 'Abandonar', exact: true }).click()
    const alert = app.getByRole('alert').filter({ hasText: 'No se ha podido abandonar la investigación' })
    await expect(alert).toContainText('Esta investigación ya ha terminado.')
    await expect(app.getByRole('button', { name: 'Abandonar la investigación' })).toBeVisible()
  })

  test('the investigation.canceled event shows the canceled screen', async ({ app, backend }) => {
    await serveCanceledState(app, backend)
    await signInAsLead(app)
    await openCase(app)
    await expect(app.getByText('En directo')).toBeVisible()
    backend.status = 'CANCELED'
    await backend.emit('investigation.canceled', {})
    await expect(app.getByRole('heading', { level: 1, name: 'Investigación abandonada' })).toBeVisible()
  })
})
