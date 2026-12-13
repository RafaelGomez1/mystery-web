import type { Page } from '@playwright/test'
import { INVESTIGATION_ID, type FakeBackend } from './support/backend'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { callsTo, dialog, openCase, openSection, serveCanceledState, signInAsLead, skipBriefing } from './support/lead'

/** Opens the desk at the final stage ("¿Quién fue?") and opens the accusation, as the Lead does. */
async function openFinalStage(page: Page, backend: FakeBackend, { start = true }: { start?: boolean } = {}) {
  await signInAsLead(page)
  backend.stage = 2
  backend.solutionRevealed = true
  await openCase(page)
  await expect(page.getByText('Etapa 3 de 3')).toBeVisible()
  await expect(page.getByText('En directo')).toBeVisible()
  if (!start) return
  await page.getByRole('button', { name: 'Iniciar acusación' }).click()
  await expect(page.getByRole('radio')).toHaveCount(3)
}

/** Picks a suspect and confirms the accusation. */
async function accuse(page: Page, name: string) {
  await page.getByRole('radio', { name }).check()
  await page.getByRole('button', { name: `Acusar a ${name}` }).click()
  const confirm = dialog(page, `¿Acusar a ${name}?`)
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: 'Acusar' }).click()
}

test.describe('accusation', () => {
  test('nothing can be picked until the Lead opens the accusation, and opening it is one call', async ({ app, backend }) => {
    await openFinalStage(app, backend, { start: false })
    await expect(app.getByRole('radio')).toHaveCount(0)
    await expect(app.getByRole('button', { name: /Acusar a|Elige a un sospechoso/ })).toHaveCount(0)
    await app.getByRole('button', { name: 'Iniciar acusación' }).click()
    await expect(app.getByRole('radio')).toHaveCount(3)
    expect(callsTo(backend, 'POST', /\/accusation\/start$/)).toHaveLength(1)
    expect(callsTo(backend, 'POST', /\/accusation\/start$/)[0].auth).toMatch(/^Bearer /)
    await expect(app.getByRole('button', { name: 'Iniciar acusación' })).toHaveCount(0)
  })

  test('a refresh after the accusation started goes straight to the portraits', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await app.reload()
    await skipBriefing(app)
    await expect(app.getByRole('radio')).toHaveCount(3)
    await expect(app.getByRole('button', { name: 'Iniciar acusación' })).toHaveCount(0)
  })

  test('the accuse button needs a suspect and a confirmation', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await expect(app.getByText('Quedan 3 intentos', { exact: true })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Elige a un sospechoso' })).toBeDisabled()

    await app.getByRole('radio', { name: 'Elvira Montes' }).check()
    await app.getByRole('button', { name: 'Acusar a Elvira Montes' }).click()
    const confirm = dialog(app, '¿Acusar a Elvira Montes?')
    await confirm.getByRole('button', { name: 'Cancelar' }).click()
    await expect(confirm).toBeHidden()
    expect(callsTo(backend, 'POST', /\/solve$/)).toHaveLength(0)
    await expect(app.getByText('Quedan 3 intentos', { exact: true })).toBeVisible()
  })

  test('wrong accusations rule portraits out until the case ends unsolved', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await expectHealthyLayout(app)

    await accuse(app, 'Elvira Montes')
    await expect(app.getByRole('radio', { name: 'Elvira Montes, inocente' })).toBeDisabled()
    await expect(app.getByText('Quedan 2 intentos', { exact: true })).toBeVisible()
    await expect(app.getByText('Inocente', { exact: true })).toBeVisible()

    await accuse(app, 'Ramón el revisor')
    await expect(app.getByRole('radio', { name: 'Ramón el revisor, inocente' })).toBeDisabled()
    await expect(app.getByText('Queda 1 intento', { exact: true })).toBeVisible()
    await expectHealthyLayout(app)

    const solves = callsTo(backend, 'POST', /\/solve$/)
    expect(solves.map((c) => c.body)).toEqual([{ characterId: 'c1' }, { characterId: 'c2' }])
    expect(solves[0].auth).toMatch(/^Bearer /)
  })

  test('the last wrong accusation ends the case unsolved with a sheet that points to the room screen', async ({ app, backend }) => {
    backend.attemptsLeft = 1
    backend.accused = ['c1', 'c3']
    await signInAsLead(app)
    backend.stage = 2
    backend.solutionRevealed = true
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    await openCase(app)
    await expect(app.getByRole('radio', { name: 'Elvira Montes, inocente' })).toBeDisabled()
    await expect(app.getByText('En directo')).toBeVisible()
    await accuse(app, 'Ramón el revisor')
    await expect(app.getByRole('heading', { level: 1, name: 'Caso sin resolver' })).toBeVisible()
    const sheet = dialog(app, 'Caso sin resolver')
    // The sheet names the culprit even when the room missed: who it was, the attempts used up and who was accused.
    await expect(sheet).toContainText('Fue Don Aurelio.')
    await expect(sheet).toContainText('Tres tiros, tres fallos')
    await expect(sheet).toContainText('Acusasteis a Elvira Montes y Ramón el revisor')
    await expectHealthyLayout(app)
    await sheet.getByRole('button', { name: 'Cerrar' }).click()
    await expect(sheet).toBeHidden()
    await expect(app.getByText('El culpable sigue suelto.')).toBeVisible()
    await expect(app.getByRole('link', { name: 'Ir a tus casos' })).toBeVisible()
  })

  test('the right suspect solves the case with a sheet that shows the culprit', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    await accuse(app, 'Don Aurelio')
    await expect(app.getByRole('heading', { level: 1, name: '¡Caso resuelto!' })).toBeVisible()
    const sheet = dialog(app, 'Caso resuelto')
    await expect(sheet).toContainText('Don Aurelio')
    await expect(sheet).toContainText('Acertasteis al primer intento')
    await expectHealthyLayout(app)
    expect(callsTo(backend, 'POST', /\/solve$/).map((c) => c.body)).toEqual([{ characterId: 'c3' }])

    await sheet.getByRole('button', { name: 'Cerrar' }).click()
    await expect(sheet).toBeHidden()
    await expect(app.getByText('Habéis señalado al culpable.')).toBeVisible()
    await app.getByRole('link', { name: 'Ir a tus casos' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Mis casos' })).toBeVisible()
  })

  test('a failed accusation shows the mapped message', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    backend.failures[`POST /v1/api/investigations/${INVESTIGATION_ID}/solve`] = { status: 409, code: 'INVESTIGATION_ALREADY_FINISHED' }
    await accuse(app, 'Elvira Montes')
    const alert = app.getByRole('alert').filter({ hasText: 'La acusación no ha llegado' })
    await expect(alert).toContainText('Caso cerrado.')
  })

  test('a failed start shows the mapped message and keeps the button', async ({ app, backend }) => {
    await openFinalStage(app, backend, { start: false })
    backend.failures[`POST /v1/api/investigations/${INVESTIGATION_ID}/accusation/start`] = { status: 409, code: 'STAGE_NOT_FINAL' }
    await app.getByRole('button', { name: 'Iniciar acusación' }).click()
    const alert = app.getByRole('alert').filter({ hasText: 'La acusación no ha empezado' })
    await expect(alert).toContainText('Aún no hay pruebas para acusar.')
    await expect(app.getByRole('button', { name: 'Iniciar acusación' })).toBeEnabled()
  })

  test('the accusation.succeeded event shows the solved screen', async ({ app, backend }) => {
    await openFinalStage(app, backend)
    backend.status = 'FINISHED'
    await backend.emit('accusation.succeeded', { characterId: 'c3' })
    await expect(app.getByRole('heading', { level: 1, name: '¡Caso resuelto!' })).toBeVisible()
  })
})

test.describe('abandoning', () => {
  test('confirming abandons the investigation and shows the canceled screen', async ({ app, backend }) => {
    await serveCanceledState(app, backend)
    await signInAsLead(app)
    await openCase(app)
    await openSection(app, 'Patrulla')
    await app.getByRole('button', { name: 'Dar carpetazo' }).click()
    const confirm = dialog(app, '¿Dar carpetazo al caso?')
    await expect(confirm).toContainText('No se puede deshacer')
    expect(callsTo(backend, 'POST', /\/abandon$/)).toHaveLength(0)
    await confirm.getByRole('button', { name: 'Dar carpetazo', exact: true }).click()

    await expect(app.getByRole('heading', { level: 1, name: 'Carpetazo' })).toBeVisible()
    await expect(app.getByText('Expediente archivado.')).toBeVisible()
    const calls = callsTo(backend, 'POST', /\/abandon$/)
    expect(calls).toHaveLength(1)
    expect(calls[0].auth).toMatch(/^Bearer /)
    await expectHealthyLayout(app)

    await app.getByRole('link', { name: 'Ir a tus casos' }).click()
    await expect(app.getByRole('heading', { level: 1, name: 'Mis casos' })).toBeVisible()
    // The same case can be opened again from the list.
    backend.status = 'ONGOING'
    await openCase(app)
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
  })

  test('cancelling the dialog keeps the case', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    await openSection(app, 'Patrulla')
    await app.getByRole('button', { name: 'Dar carpetazo' }).click()
    const confirm = dialog(app, '¿Dar carpetazo al caso?')
    await confirm.getByRole('button', { name: 'Cancelar' }).click()
    await expect(confirm).toBeHidden()
    await expect(app.getByRole('button', { name: 'Dar carpetazo' })).toBeEnabled()
    expect(callsTo(backend, 'POST', /\/abandon$/)).toHaveLength(0)
  })

  test('Escape closes the dialog without abandoning', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    await openSection(app, 'Patrulla')
    await app.getByRole('button', { name: 'Dar carpetazo' }).click()
    const confirm = dialog(app, '¿Dar carpetazo al caso?')
    await expect(confirm).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    expect(callsTo(backend, 'POST', /\/abandon$/)).toHaveLength(0)
  })

  test('an abandon failure shows the mapped message and keeps the desk', async ({ app, backend }) => {
    await signInAsLead(app)
    await openCase(app)
    backend.failures[`POST /v1/api/investigations/${INVESTIGATION_ID}/abandon`] = { status: 409, code: 'INVESTIGATION_ALREADY_FINISHED' }
    await openSection(app, 'Patrulla')
    await app.getByRole('button', { name: 'Dar carpetazo' }).click()
    await dialog(app, '¿Dar carpetazo al caso?').getByRole('button', { name: 'Dar carpetazo', exact: true }).click()
    const alert = app.getByRole('alert').filter({ hasText: 'No se ha podido abandonar la investigación' })
    await expect(alert).toContainText('Caso cerrado.')
    await expect(app.getByRole('button', { name: 'Dar carpetazo' })).toBeVisible()
  })

  test('the investigation.canceled event shows the canceled screen', async ({ app, backend }) => {
    await serveCanceledState(app, backend)
    await signInAsLead(app)
    await openCase(app)
    await expect(app.getByText('En directo')).toBeVisible()
    backend.status = 'CANCELED'
    await backend.emit('investigation.canceled', {})
    await expect(app.getByRole('heading', { level: 1, name: 'Carpetazo' })).toBeVisible()
  })
})
