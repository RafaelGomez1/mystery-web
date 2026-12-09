import type { Page } from '@playwright/test'
import { CHARACTERS, INVESTIGATION_ID, INVITE_CODE } from './support/backend'
import { expectHealthyLayout, viewportKind } from './support/checks'
import { expect, test } from './support/fixtures'
import { dropStream, joinDetective, QUERY_RETRY_TIMEOUT, stateReads, streamUrls } from './support/seats'

// The detective is a phone view: under 768 px a tab bar switches Caso / Personajes, from 768 px both sit side by side.
const narrow = () => viewportKind() === 'phone'

/** Makes the Personajes section visible (a tab on a phone, already there otherwise). */
async function showCharacters(page: Page) {
  if (narrow()) await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /Personajes/ }).click()
  await expect(page.getByRole('heading', { name: 'Personajes' })).toBeVisible()
}

test.describe('detective join', () => {
  test('a valid invite code assigns a name and opens the case', async ({ app, backend }) => {
    await app.goto('/join')
    await expect(app.getByRole('heading', { name: 'Únete a la investigación' })).toBeVisible()
    await expectHealthyLayout(app)

    await app.getByLabel('Código de invitación').fill(INVITE_CODE)
    await app.getByRole('button', { name: 'Entrar' }).click()

    await expect(app.getByText('Tu nombre en este caso es')).toBeVisible()
    await expect(app.getByText('Zorro Veloz')).toBeVisible()
    await app.getByRole('button', { name: 'Abrir el expediente' }).click()

    await app.waitForURL(`**/detective/${INVESTIGATION_ID}`)
    await expect(app.getByText('Detective Zorro Veloz')).toBeVisible()
    expect(backend.seats.has('DETECTIVE')).toBe(true)
    expect(backend.calls.find((c) => c.path === '/v1/api/investigations/members/detective')?.body).toEqual({ inviteCode: INVITE_CODE })
  })

  test('the link from the lead joins on arrival and the code leaves the address bar', async ({ app }) => {
    await app.goto(`/join#code=${INVITE_CODE}`)
    await expect(app.getByText('Zorro Veloz')).toBeVisible()
    expect(app.url()).not.toContain('#')
    expect(app.url()).not.toContain(INVITE_CODE)
  })

  test('an invalid code shows the generic failure and keeps the form', async ({ app, backend }) => {
    await app.goto('/join')
    const input = app.getByLabel('Código de invitación')
    await input.fill('not-the-code')
    await app.getByRole('button', { name: 'Entrar' }).click()

    await expect(app.getByRole('alert')).toHaveText('No se puede entrar con ese código. Pide uno nuevo a quien dirige el caso.')
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(app.url()).toMatch(/\/join$/)
    expect(backend.seats.has('DETECTIVE')).toBe(false)

    // Editing the code clears the message.
    await input.fill(INVITE_CODE)
    await expect(app.getByRole('alert')).toHaveText('')
  })

  test('a full investigation and a dead network have their own messages', async ({ app, backend }) => {
    backend.failures['POST /v1/api/investigations/members/detective'] = { status: 409, code: 'INVESTIGATION_FULL' }
    await app.goto('/join')
    await app.getByLabel('Código de invitación').fill(INVITE_CODE)
    await app.getByRole('button', { name: 'Entrar' }).click()
    await expect(app.getByRole('alert')).toHaveText('La investigación está completa. Pregunta a quien dirige el caso.')

    backend.failures['POST /v1/api/investigations/members/detective'] = undefined
    await app.route('**/v1/api/investigations/members/detective', (route) => route.abort())
    await app.getByLabel('Código de invitación').fill(`${INVITE_CODE}-2`)
    await app.getByRole('button', { name: 'Entrar' }).click()
    await expect(app.getByRole('alert')).toHaveText('No hay conexión con el servidor. Comprueba tu red e inténtalo de nuevo.')
  })

  test('the submit button stays disabled until there is a code', async ({ app }) => {
    await app.goto('/join')
    const enter = app.getByRole('button', { name: 'Entrar' })
    await expect(enter).toBeDisabled()
    await app.getByLabel('Código de invitación').fill('x')
    await expect(enter).toBeEnabled()
  })

  test('a returning detective skips the form and keeps the seat after a reload', async ({ app }) => {
    await joinDetective(app)
    await app.goto('/join')
    await app.waitForURL(`**/detective/${INVESTIGATION_ID}`)
    await app.reload()
    await expect(app.getByText('Detective Zorro Veloz')).toBeVisible()
  })

  test('the live route without a seat redirects to join', async ({ app }) => {
    await app.goto(`/detective/${INVESTIGATION_ID}`)
    await app.waitForURL('**/join')
    await expect(app.getByRole('heading', { name: 'Únete a la investigación' })).toBeVisible()
  })
})

test.describe('detective case view', () => {
  test('shows the stage, its question and only revealed hints, never the solution', async ({ app, backend }) => {
    backend.revealedHints = 1
    backend.solutionRevealed = true // the detective API must strip it
    await joinDetective(app)

    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByText('¿Desde qué teléfono se hizo la llamada?')).toBeVisible()
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
    await expect(app.getByText('Pista 1', { exact: true })).toBeVisible()
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
    await expect(app.getByText('La cabina estaba junto al andén.')).toHaveCount(0)
    await expect(app.getByText('Desde la cabina del andén 4.')).toHaveCount(0)
    await expect(app.getByText('Solución')).toHaveCount(0)
    await expect(app.getByText('Pistas: ')).toHaveCount(0)
    await expectHealthyLayout(app)
  })

  test('says so when no hint has been revealed yet', async ({ app }) => {
    await joinDetective(app)
    await expect(app.getByText('Todavía no se ha revelado ninguna pista.')).toBeVisible()
    await expect(app.getByText('Mira la hora del registro.')).toHaveCount(0)
  })

  test('a failed state read offers a retry that recovers', async ({ app, backend }) => {
    backend.failures[`GET /v1/api/investigations/${INVESTIGATION_ID}`] = { status: 500, code: 'BOOM' }
    await app.goto('/join')
    await app.getByLabel('Código de invitación').fill(INVITE_CODE)
    await app.getByRole('button', { name: 'Entrar' }).click()
    await app.getByRole('button', { name: 'Abrir el expediente' }).click()

    await expect(app.getByRole('alert')).toContainText('No hemos podido abrir la mesa de investigación')
    backend.failures[`GET /v1/api/investigations/${INVESTIGATION_ID}`] = undefined
    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
  })
})

test.describe('detective characters view', () => {
  test('lists the characters and opens a card, closed by button or Escape', async ({ app }) => {
    await joinDetective(app)
    await showCharacters(app)
    for (const c of CHARACTERS) await expect(app.getByRole('button', { name: `Ver a ${c.name}` })).toBeVisible()
    await expectHealthyLayout(app)

    await app.getByRole('button', { name: 'Ver a Elvira Montes' }).click()
    const card = app.getByRole('dialog', { name: 'Elvira Montes' })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: 'Cerrar' }).click()
    await expect(card).toBeHidden()

    await app.getByRole('button', { name: 'Ver a Don Aurelio' }).click()
    await expect(app.getByRole('dialog', { name: 'Don Aurelio' })).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(app.getByRole('dialog', { name: 'Don Aurelio' })).toBeHidden()
  })

  test('has no notes and no accusation controls', async ({ app }) => {
    await joinDetective(app)
    await showCharacters(app)
    await expect(app.getByText('Archivar en el tablero')).toHaveCount(0)
    await expect(app.getByText('Acusar')).toHaveCount(0)
  })

  test('a failed characters read offers a retry', async ({ app, backend }) => {
    const key = 'GET /v1/api/cases/1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed/characters'
    backend.failures[key] = { status: 500, code: 'BOOM' }
    await joinDetective(app)
    await showCharacters(app)
    await expect(app.getByRole('alert').filter({ hasText: 'No se han podido cargar los personajes.' })).toBeVisible({ timeout: QUERY_RETRY_TIMEOUT })

    backend.failures[key] = undefined
    await app.getByRole('button', { name: 'Volver a intentarlo' }).click()
    await expect(app.getByRole('button', { name: 'Ver a Elvira Montes' })).toBeVisible()
  })

  test('on a phone the tab bar switches sections', async ({ app }) => {
    test.skip(!narrow(), 'the tab bar only exists under 768 px')
    await joinDetective(app)
    const tabs = app.getByRole('navigation', { name: 'Secciones' })
    await expect(tabs.getByRole('button', { name: /Caso/ })).toHaveAttribute('aria-current', 'page')
    await expect(app.getByRole('heading', { name: 'Personajes' })).toHaveCount(0)

    await tabs.getByRole('button', { name: /Personajes/ }).click()
    await expect(tabs.getByRole('button', { name: /Personajes/ })).toHaveAttribute('aria-current', 'page')
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toHaveCount(0)
    await tabs.getByRole('button', { name: /Caso/ }).click()
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
  })

  test('on tablet and wider both sections are on screen and there is no tab bar', async ({ app }) => {
    test.skip(narrow(), 'phone layout is covered above')
    await joinDetective(app)
    await expect(app.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0)
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByRole('heading', { name: 'Personajes' })).toBeVisible()
  })
})

test.describe('detective live events', () => {
  test('a revealed hint arrives over the stream, announced and without spoilers', async ({ app, backend }) => {
    await joinDetective(app)
    await expect(app.getByText('Todavía no se ha revelado ninguna pista.')).toBeVisible()

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })

    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
    await expect(app.getByText('Todavía no se ha revelado ninguna pista.')).toHaveCount(0)
    await expect(app.getByText('La cabina estaba junto al andén.')).toHaveCount(0)
    await expect(app.getByText('Nueva pista revelada.')).toHaveCount(1)

    backend.revealedHints = 2
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-2' })
    await expect(app.getByText('La cabina estaba junto al andén.')).toBeVisible()
  })

  test('an unlocked stage replaces the question', async ({ app, backend }) => {
    await joinDetective(app)
    backend.stage = 1
    backend.revealedHints = 0
    backend.solutionRevealed = false
    await backend.emit('stage.unlocked', { stageId: 's2' })

    await expect(app.getByRole('heading', { name: 'El andén vacío' })).toBeVisible()
    await expect(app.getByText('¿Quién validó el billete de Elvira?')).toBeVisible()
    await expect(app.getByText('Etapa 2 de 3')).toBeVisible()
    await expect(app.getByText('La llamada de madrugada')).toHaveCount(0)
    await expect(app.getByText('Nueva etapa del caso.')).toHaveCount(1)

    // The last stage asks who did it.
    backend.stage = 2
    await backend.emit('stage.unlocked', { stageId: 's3' })
    await expect(app.getByText('Etapa 3 de 3')).toBeVisible()
    await expect(app.getByText('¿Quién fue?')).toBeVisible()
  })

  test('a phone shows a "new" mark on the Caso tab when the case changes behind it', async ({ app, backend }) => {
    test.skip(!narrow(), 'the tab bar only exists under 768 px')
    await joinDetective(app)
    await showCharacters(app)
    await expect(app.getByText('Novedades en el caso')).toHaveCount(0)

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })
    await expect(app.getByText('Novedades en el caso')).toHaveCount(1)

    await app.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /Caso/ }).click()
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
    await expect(app.getByText('Novedades en el caso')).toHaveCount(0)
  })

  test('replayed events refresh the state but do not mark, announce or stamp anything', async ({ app, backend }) => {
    await joinDetective(app)
    if (narrow()) await showCharacters(app)
    const before = stateReads(backend)

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' }, true)
    await backend.emit('accusation.failed', { characterId: 'c1' }, true)
    await expect.poll(() => stateReads(backend)).toBeGreaterThan(before)

    await expect(app.getByText('Nueva pista revelada.')).toHaveCount(0)
    await expect(app.getByText('Acusación fallida.')).toHaveCount(0)
    await expect(app.getByText('Falso', { exact: true })).toHaveCount(0)
    await expect(app.getByText('Novedades en el caso')).toHaveCount(0)

    if (narrow()) await app.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /Caso/ }).click()
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
  })

  test('a wrong accusation stamps the sheet, names the accused and can be closed', async ({ app, backend }) => {
    await joinDetective(app)
    await backend.emit('accusation.failed', { characterId: 'c1' })

    await expect(app.getByText('Falso', { exact: true })).toBeVisible()
    await expect(app.getByText('Habéis señalado a Elvira Montes, pero no es quien buscáis.')).toBeVisible()
    await expect(app.getByText('Acusación fallida.')).toHaveCount(1)
    await expectHealthyLayout(app)

    await app.getByRole('button', { name: 'Cerrar' }).click()
    await expect(app.getByText('Falso', { exact: true })).toBeHidden()
    // The case stays usable afterwards.
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
  })

  test('a wrong accusation with no known character falls back to the anonymous text; Escape closes it', async ({ app, backend }) => {
    await joinDetective(app)
    await backend.emit('accusation.attemptsExhausted', {})
    await expect(app.getByText('Esa no es la persona que buscáis.')).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(app.getByText('Esa no es la persona que buscáis.')).toBeHidden()
  })

  test('a successful accusation opens the closing stamp and the end of the investigation replaces the case', async ({ app, backend }) => {
    await joinDetective(app)
    await backend.emit('accusation.succeeded', { characterId: 'c3' })
    await expect(app.getByText('¡Habéis dado con el culpable!')).toBeVisible()
    await expect(app.getByText('Caso resuelto.')).toHaveCount(1)

    backend.status = 'FINISHED'
    await backend.emit('investigation.ended', {})
    await expect(app.getByRole('heading', { name: 'La investigación ha terminado' })).toBeVisible()
    await expect(app.getByText('Mirad la pantalla de la sala: allí se cuenta el final.')).toBeVisible()
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toHaveCount(0)
    await expect(app.getByText('En directo')).toHaveCount(0)
  })

  test('an investigation that ends without a stamp still shows the end page', async ({ app, backend }) => {
    await joinDetective(app)
    backend.status = 'FINISHED'
    await backend.emit('investigation.ended', {})
    await expect(app.getByRole('heading', { name: 'La investigación ha terminado' })).toBeVisible()
  })

  test('a canceled investigation sends the detective back to join, forgetting the seat', async ({ app, backend }) => {
    await joinDetective(app)
    backend.status = 'CANCELED'
    await backend.emit('investigation.canceled', {})

    await expect(app.getByRole('heading', { name: 'Investigación abandonada' })).toBeVisible()
    await expect(app.getByText('Quien dirigía el caso ha cerrado este expediente.')).toBeVisible()
    await app.getByRole('link', { name: 'Unirme con otro código' }).click()
    await app.waitForURL('**/join')
    await expect(app.getByRole('heading', { name: 'Únete a la investigación' })).toBeVisible()
    await expect(app.getByLabel('Código de invitación')).toBeVisible()
  })
})

test.describe('detective stream', () => {
  test('a dropped stream shows the reconnecting lamp, comes back by itself and keeps receiving events', async ({ app, backend }) => {
    await joinDetective(app)
    expect((await streamUrls(app)).at(-1)).toMatch(new RegExp(`/v1/api/investigations/${INVESTIGATION_ID}/events\\?seat=detective$`))

    await dropStream(app)
    await expect(app.getByText('Reconectando…')).toBeVisible()
    await expect(app.getByText('En directo')).toBeVisible({ timeout: 10_000 })
    await expect.poll(async () => (await streamUrls(app)).length).toBe(2)

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
  })

  test('a reconnect asks to resume after the last event it saw', async ({ app, backend }) => {
    await joinDetective(app)
    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()

    await dropStream(app)
    await expect(app.getByText('En directo')).toBeVisible({ timeout: 10_000 })
    await expect.poll(async () => (await streamUrls(app)).at(-1)).toMatch(/\/events\?lastEventId=\d+&seat=detective$/)
  })

  test('a drop when the seat is gone ends in the "you left" panel', async ({ app, backend }) => {
    await joinDetective(app)
    backend.status = 'CANCELED' // the state read now answers 404: the seat is gone
    await dropStream(app)
    await expect(app.getByRole('heading', { name: 'Has salido de la investigación' })).toBeVisible()
    await expect(app.getByRole('link', { name: 'Unirme con otro código' })).toBeVisible()
  })
})
