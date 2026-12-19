import type { Page } from '@playwright/test'
import { CHARACTERS, INVESTIGATION_ID, INVITE_CODE } from './support/backend'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { dropStream, inviteLink, joinDetective, QUERY_RETRY_TIMEOUT, stateReads, streamUrls } from './support/seats'

/** Makes the Sospechosos section visible. */
async function showCharacters(page: Page) {
  await page.getByRole('tablist', { name: 'Secciones' }).getByRole('tab', { name: /Sospechosos/ }).click()
  await expect(page.getByRole('heading', { name: 'Sospechosos' })).toBeVisible()
}

test.describe('detective join', () => {
  test('the invite link opens on the teletype, assigns a name and opens the case', async ({ app, backend }) => {
    await app.goto(inviteLink())
    // No form: Central's machine is up from the first frame.
    await expect(app.locator('.teletype')).toBeVisible()
    await expect(app.getByRole('textbox')).toHaveCount(0)

    // By role: the teletype and its announcement carry the same words while the arrival plays.
    await expect(app.getByRole('heading', { name: 'Tu nombre en clave: Zorro Veloz' })).toBeVisible()
    await app.getByRole('button', { name: 'Abrir el expediente' }).click()

    await app.waitForURL(`**/detective/${INVESTIGATION_ID}`)
    await expect(app.getByText('Detective Zorro Veloz')).toBeVisible()
    expect(backend.seats.has('DETECTIVE')).toBe(true)
    expect(backend.calls.find((c) => c.path === '/v1/api/investigations/members/detective')?.body).toEqual({ inviteCode: INVITE_CODE })
  })

  test('the link from the lead joins on arrival and the code leaves the address bar', async ({ app }) => {
    await app.goto(inviteLink())
    await expect(app.getByRole('heading', { name: 'Tu nombre en clave: Zorro Veloz' })).toBeVisible()
    expect(app.url()).not.toContain('#')
    expect(app.url()).not.toContain(INVITE_CODE)
  })

  test('an invalid code is refused on the teletype, with nothing to type or press', async ({ app, backend }) => {
    await app.goto(inviteLink('not-the-code'))
    await expect(app.getByRole('alert')).toHaveText('Este pase ya no sirve. Pide uno nuevo al inspector.')
    await expect(app.getByText('Pase no válido')).toBeVisible()
    await expect(app.getByRole('textbox')).toHaveCount(0)
    await expect(app.getByRole('button')).toHaveCount(0)
    expect(app.url()).not.toContain('not-the-code')
    expect(backend.seats.has('DETECTIVE')).toBe(false)
    await expectHealthyLayout(app)
  })

  test('a full investigation is refused; a cut line offers a retry that gets in', async ({ app, backend }) => {
    backend.failures['POST /v1/api/investigations/members/detective'] = { status: 409, code: 'INVESTIGATION_FULL' }
    await app.goto(inviteLink())
    await expect(app.getByRole('alert')).toHaveText('No caben más agentes en este caso. Habla con el inspector.')
    await expect(app.getByRole('button')).toHaveCount(0)

    backend.failures['POST /v1/api/investigations/members/detective'] = undefined
    await app.route('**/v1/api/investigations/members/detective', (route) => route.abort())
    await app.goto(inviteLink())
    await expect(app.getByRole('alert')).toHaveText('No hemos podido hablar con Central. Revisa la conexión.')
    const retry = app.getByRole('button', { name: 'Reintentar' })
    await expect(retry).toBeFocused()

    await app.unroute('**/v1/api/investigations/members/detective')
    await retry.click()
    await expect(app.getByRole('heading', { name: 'Tu nombre en clave: Zorro Veloz' })).toBeVisible()
    expect(backend.calls.filter((c) => c.path === '/v1/api/investigations/members/detective').at(-1)?.body).toEqual({ inviteCode: INVITE_CODE })
  })

  test('a link without a code asks for the link again and sends nothing', async ({ app, backend }) => {
    await app.goto('/join')
    await expect(app.getByRole('heading', { name: 'Pase incompleto' })).toBeVisible()
    await expect(app.getByRole('textbox')).toHaveCount(0)
    await expect(app.getByRole('button')).toHaveCount(0)
    expect(backend.calls.filter((c) => c.path.endsWith('/members/detective'))).toHaveLength(0)
    await expectHealthyLayout(app)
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
    await expect(app.getByRole('heading', { name: 'Pase incompleto' })).toBeVisible()
  })
})

test.describe('detective case view', () => {
  test('shows the stage, its question and only revealed hints, and no solution before it is revealed', async ({ app, backend }) => {
    backend.revealedHints = 1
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

  test('a revealed solution reaches the case file, marked as new', async ({ app, backend }) => {
    await joinDetective(app)
    await showCharacters(app)

    backend.solutionRevealed = true
    await backend.emit('stage.solutionRevealed', { stageId: 's1' })
    await expect(app.getByText('Solución revelada. Está en el expediente.')).toHaveCount(1)
    await expect(app.getByText('Pruebas nuevas')).toHaveCount(1)

    await app.getByRole('tablist', { name: 'Secciones' }).getByRole('tab', { name: /Pruebas/ }).click()
    await expect(app.getByRole('heading', { name: /Solución · Nueva/ })).toBeVisible()
    await expect(app.getByText('Desde la cabina del andén 4.')).toBeVisible()
    await expectHealthyLayout(app)
  })

  test('says so when no hint has been revealed yet', async ({ app }) => {
    await joinDetective(app)
    await expect(app.getByText('Ni una pista, de momento.')).toBeVisible()
    await expect(app.getByText('Mira la hora del registro.')).toHaveCount(0)
  })

  test('a failed state read offers a retry that recovers', async ({ app, backend }) => {
    backend.failures[`GET /v1/api/investigations/${INVESTIGATION_ID}`] = { status: 500, code: 'BOOM' }
    await app.goto(inviteLink())
    await app.getByRole('button', { name: 'Abrir el expediente' }).click()

    await expect(app.getByRole('alert')).toContainText('Tu mesa no responde')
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
    await expect(app.getByText('Añadir')).toHaveCount(0)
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

  test('the tabs switch between Evidencias (the landing) and Sospechosos', async ({ app }) => {
    await joinDetective(app)
    const tabs = app.getByRole('tablist', { name: 'Secciones' })
    await expect(tabs.getByRole('tab', { name: /Pruebas/ })).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByRole('heading', { name: 'Sospechosos' })).toBeHidden()

    await tabs.getByRole('tab', { name: /Sospechosos/ }).click()
    await expect(tabs.getByRole('tab', { name: /Sospechosos/ })).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeHidden()
    await tabs.getByRole('tab', { name: /Pruebas/ }).click()
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
  })
})

test.describe('detective live events', () => {
  test('a revealed hint arrives over the stream, announced and without spoilers', async ({ app, backend }) => {
    await joinDetective(app)
    await expect(app.getByText('Ni una pista, de momento.')).toBeVisible()

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })

    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
    await expect(app.getByText('Ni una pista, de momento.')).toHaveCount(0)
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

  test('the Evidencias tab shows a "new" mark when the stage changes behind it', async ({ app, backend }) => {
    await joinDetective(app)
    await showCharacters(app)
    await expect(app.getByText('Pruebas nuevas')).toHaveCount(0)

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })
    await expect(app.getByText('Pruebas nuevas')).toHaveCount(1)

    await app.getByRole('tablist', { name: 'Secciones' }).getByRole('tab', { name: /Pruebas/ }).click()
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
    await expect(app.getByText('Pruebas nuevas')).toHaveCount(0)
  })

  test('replayed events refresh the state but do not mark, announce or stamp anything', async ({ app, backend }) => {
    await joinDetective(app)
    await showCharacters(app)
    const before = stateReads(backend)

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' }, true)
    await backend.emit('accusation.failed', { characterId: 'c1' }, true)
    await expect.poll(() => stateReads(backend)).toBeGreaterThan(before)

    await expect(app.getByText('Nueva pista revelada.')).toHaveCount(0)
    await expect(app.getByText('Acusación fallida.')).toHaveCount(0)
    await expect(app.getByText('Inocente', { exact: true })).toHaveCount(0)
    await expect(app.getByText('Pruebas nuevas')).toHaveCount(0)

    await app.getByRole('tablist', { name: 'Secciones' }).getByRole('tab', { name: /Pruebas/ }).click()
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
  })

  test('a wrong accusation stamps the sheet, names the accused and can be closed', async ({ app, backend }) => {
    await joinDetective(app)
    await backend.emit('accusation.failed', { characterId: 'c1' })

    await expect(app.getByText('Inocente', { exact: true })).toBeVisible()
    await expect(app.getByText('Elvira Montes tiene coartada.')).toBeVisible()
    await expect(app.getByText('Acusación fallida.')).toHaveCount(1)
    await expectHealthyLayout(app)

    await app.getByRole('button', { name: 'Cerrar' }).click()
    await expect(app.getByText('Inocente', { exact: true })).toBeHidden()
    // The case stays usable afterwards.
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
  })

  test('a wrong accusation with no known character falls back to the anonymous text; Escape closes it', async ({ app, backend }) => {
    await joinDetective(app)
    await backend.emit('accusation.failed', { characterId: 'zzz' })
    await expect(app.getByText('Tiene coartada.')).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(app.getByText('Tiene coartada.')).toBeHidden()
  })

  test('a successful accusation opens the finale sheet and the end of the investigation replaces the case', async ({ app, backend }) => {
    await joinDetective(app)
    // Like the real API, the case is already finished when the success arrives: the sheet reads the culprit.
    backend.status = 'FINISHED'
    await backend.emit('accusation.succeeded', { characterId: 'c3' })
    const sheet = app.getByRole('dialog', { name: 'Caso resuelto' })
    await expect(sheet).toContainText('Fue Don Aurelio.', { timeout: 10_000 })
    await expect(sheet).toContainText('Acertasteis al primer intento')
    await expect(app.getByText('Lo tenéis. Caso cerrado.')).toHaveCount(0)
    await sheet.getByRole('button', { name: 'Cerrar' }).click()
    await expect(sheet).toBeHidden()

    await backend.emit('investigation.ended', {})
    await expect(app.getByRole('heading', { name: 'Fin de las diligencias' })).toBeVisible()
    await expect(app.getByText('Fue Don Aurelio. Caso archivado.')).toBeVisible()
    await expect(app.getByRole('button', { name: 'Leer «Sentencia»' })).toBeVisible()
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toHaveCount(0)
    await expect(app.getByText('En directo')).toHaveCount(0)
  })

  test('an investigation that ends without a stamp still shows the end page', async ({ app, backend }) => {
    await joinDetective(app)
    backend.status = 'FINISHED'
    await backend.emit('investigation.ended', {})
    await expect(app.getByRole('heading', { name: 'Fin de las diligencias' })).toBeVisible()
  })

  test('a canceled investigation sends the detective back to join, forgetting the seat', async ({ app, backend }) => {
    await joinDetective(app)
    backend.status = 'CANCELED'
    await backend.emit('investigation.canceled', {})

    await expect(app.getByRole('heading', { name: 'Investigación archivada' })).toBeVisible()
    await expect(app.getByText('El inspector ha archivado el caso.')).toBeVisible()
    await app.getByRole('link', { name: 'Usar otro pase' }).click()
    await app.waitForURL('**/join')
    await expect(app.getByRole('heading', { name: 'Pase incompleto' })).toBeVisible()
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
    backend.status = 'CANCELED' // the state read now answers 401: the seat is gone
    await dropStream(app)
    await expect(app.getByRole('heading', { name: 'Te han retirado del caso' })).toBeVisible()
    await expect(app.getByRole('link', { name: 'Usar otro pase' })).toBeVisible()
  })
})

test.describe('detective intro (la escena inicial)', () => {
  /** The fake backend starts on stage 1; a later route answers the detective's state read with the intro until `scene.phase` is null. */
  async function openOnIntro(app: Page, phase: 'NOT_STARTED' | 'STARTED') {
    const scene: { phase: 'NOT_STARTED' | 'STARTED' | null } = { phase }
    await app.route(new RegExp(`/v1/api/investigations/${INVESTIGATION_ID}\\?seat=detective`), async (route) => {
      if (scene.phase === null) return route.fallback()
      const response = await route.fetch()
      const body = await response.json()
      return route.fulfill({ response, json: { ...body, currentStage: { kind: 'INTRO', id: 's0', title: 'La última noche de Elvira', phase: scene.phase } } })
    })
    return scene
  }

  test('waits on one card, looks at the board once it starts, and gets stage 1 when it unlocks', async ({ app, backend }) => {
    const scene = await openOnIntro(app, 'NOT_STARTED')
    await joinDetective(app)

    await expect(app.getByRole('heading', { name: 'Espera la señal' })).toBeVisible()
    await expect(app.getByText('El inspector empezará cuando estéis todos.')).toBeVisible()
    await expect(app.getByRole('tab')).toHaveCount(0)
    await expect(app.locator('.who')).toContainText('Detective')
    await expectHealthyLayout(app)

    scene.phase = 'STARTED'
    await backend.emit('investigation.introStarted')
    await expect(app.getByRole('heading', { name: 'Mira el tablero' })).toBeVisible()
    await expect(app.getByText('Cuando termine, la etapa 1 llegará a este móvil.')).toBeVisible()
    await expect(app.getByRole('tab')).toHaveCount(0)

    scene.phase = null
    await backend.emit('stage.unlocked', { stageId: 's1' })
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByRole('tab', { name: /Pruebas/ })).toBeVisible()
    await expect(app.getByRole('heading', { name: 'Mira el tablero' })).toHaveCount(0)
  })

  test('reloading during the scene lands on the card again', async ({ app }) => {
    await openOnIntro(app, 'STARTED')
    await joinDetective(app)
    await app.reload()
    await expect(app.getByRole('heading', { name: 'Mira el tablero' })).toBeVisible()
  })
})
