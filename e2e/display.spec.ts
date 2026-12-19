import type { Page } from '@playwright/test'
import { DISPLAY_CODE, INVESTIGATION_ID, WALKTHROUGH } from './support/backend'
import { expectHealthyLayout, viewportKind } from './support/checks'
import { expect, test } from './support/fixtures'
import { installIntro, playsCalled, stubFilm } from './support/intro'
import { dropStream, joinDisplay, QUERY_RETRY_TIMEOUT, stateReads, TAKEOVER_TIMEOUT, ticketDigits, typeDisplayCode } from './support/seats'


const PHONE_URL = /\/v1\/api\/investigations\/[^/]+\/phone\?/
type Entry = Record<string, unknown>
const message = (number: number, name: string, text: string): Entry => ({
  type: 'message',
  number,
  phoneEventId: `pe${number}`,
  receivedAt: '2026-12-06T18:10:00Z',
  sender: { type: 'known', characterId: 'c1', name },
  content: { type: 'text', text },
})
const call = (number: number, name: string): Entry => ({
  type: 'call',
  number,
  phoneEventId: `pe${number}`,
  receivedAt: '2026-12-06T18:11:00Z',
  caller: { type: 'known', characterId: 'c2', name },
  recording: 'k',
  audioUrl: 'https://example.test/a.mp3',
})

/** FakeBackend always answers an empty phone: serve our own list (this route wins over the backend's). */
async function fakePhone(page: Page, entries: Entry[]) {
  await page.route(PHONE_URL, (route) => route.fulfill({ json: { entries } }))
}

/** On narrow screens the phone is a floating button; on a wide one it already lies on the desk. */
async function openPhone(page: Page) {
  const open = page.getByRole('button', { name: 'Abrir el teléfono' })
  if (await open.isVisible()) await open.click()
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name })

test.describe('display join', () => {
  test('a valid 8-digit code opens the wall', async ({ app, backend }) => {
    await app.goto('/display/join')
    await expect(app.getByRole('heading', { name: 'Ha entrado un caso' })).toBeVisible()
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
    await expectHealthyLayout(app)

    await typeDisplayCode(app)
    await app.waitForURL(`**/display/${INVESTIGATION_ID}`)
    await expect(app.getByRole('dialog', { name: '¿Con sonido?' })).toBeVisible()
    expect(backend.seats.has('DISPLAY')).toBe(true)
    expect(backend.calls.find((c) => c.path === '/v1/api/investigations/members/display')?.body).toEqual({ displayCode: DISPLAY_CODE })
  })

  test('the on-screen pad types the code, and Borrar removes the last digit', async ({ app }) => {
    await app.goto('/display/join')
    const pad = app.getByRole('group', { name: 'Teclado numérico' })
    const digits = ticketDigits(app)
    for (const d of '048') await pad.getByRole('button', { name: d, exact: true }).click()
    await expect(digits).toHaveText('048')
    await pad.getByRole('button', { name: 'Borrar' }).click()
    await expect(digits).toHaveText('04')
    await expect(pad.getByRole('button', { name: 'Entrar' })).toBeDisabled()

    for (const d of '817352') await pad.getByRole('button', { name: d, exact: true }).click()
    await app.waitForURL(`**/display/${INVESTIGATION_ID}`)
  })

  test('typing keeps digits only and caps the code at 8', async ({ app }) => {
    await app.goto('/display/join')
    const digits = ticketDigits(app)
    await typeDisplayCode(app, '04-81')
    await expect(digits).toHaveText('0481')
  })

  test('the link from the lead joins on arrival and the code leaves the address bar', async ({ app }) => {
    await app.goto(`/display/join#code=${DISPLAY_CODE}`)
    await app.waitForURL(`**/display/${INVESTIGATION_ID}`)
    expect(app.url()).not.toContain(DISPLAY_CODE)
  })

  test('a wrong code shows the failure, keeps the page and clears when edited', async ({ app, backend }) => {
    await app.goto('/display/join')
    const digits = ticketDigits(app)
    await typeDisplayCode(app, '12345678')

    await expect(app.getByRole('alert')).toHaveText('Código sin caso abierto. Compruébalo.')
    await expect(digits).toHaveText('12345678')
    expect(app.url()).toMatch(/\/display\/join$/)
    expect(backend.seats.has('DISPLAY')).toBe(false)

    await app.keyboard.press('Backspace')
    await expect(app.getByRole('alert')).toHaveText('')
  })

  test('a dead network has its own message', async ({ app }) => {
    await app.route('**/v1/api/investigations/members/display', (route) => route.abort())
    await app.goto('/display/join')
    await typeDisplayCode(app)
    await expect(app.getByRole('alert')).toHaveText('Se ha cortado la línea. Prueba otra vez.')
  })

  test('the wall route without a seat redirects to join', async ({ app }) => {
    await app.goto(`/display/${INVESTIGATION_ID}`)
    await app.waitForURL('**/display/join')
  })
})

test.describe('display sound gate', () => {
  test('"Activar el sonido" unlocks the sound and drops the gate', async ({ app }) => {
    await joinDisplay(app, 'on')
    await expect(app.getByRole('button', { name: 'Sonido', exact: true })).toBeVisible()
  })

  test('"Seguir sin sonido" carries on silently', async ({ app }) => {
    await joinDisplay(app, 'skip')
    // One switch: off, waiting for the press browsers need before they can play anything.
    await expect(app.getByRole('button', { name: 'Sonido Sonido sin activar', pressed: false })).toBeVisible()
    await expect(app.getByRole('tab', { selected: true })).toBeFocused()
  })

  test('any key answers the gate, leaving the sound on', async ({ app }) => {
    await joinDisplay(app, 'keep')
    await expect(app.getByRole('button', { name: 'Activar el sonido' })).toBeFocused()
    await app.keyboard.press('a')
    await expect(app.getByRole('dialog', { name: '¿Con sonido?' })).toBeHidden()
    await expect(app.getByRole('button', { name: 'Sonido', exact: true })).toBeVisible()
  })

  test('the sound switch mutes everything and turns it back on', async ({ app }) => {
    await joinDisplay(app, 'on')
    const on = app.getByRole('button', { name: 'Sonido', exact: true, pressed: true })
    await on.click()
    await expect(app.getByRole('button', { name: 'Sonido Sonido apagado', pressed: false })).toBeVisible()
    await app.getByRole('button', { name: 'Sonido Sonido apagado' }).click()
    await expect(on).toBeVisible()
  })
})

test.describe('display wall', () => {
  test('shows the stage, its question, the lamp and the hint and detective counters', async ({ app }) => {
    await joinDisplay(app)
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
    await expect(app.getByText('¿Desde qué teléfono se hizo la llamada?')).toBeVisible()
    await expect(app.getByText('Pistas: 0 de 2')).toBeVisible()
    await expect(app.getByRole('img', { name: /Detectives de servicio.*1 de servicio/ })).toBeVisible()
    await expect(app.getByRole('region', { name: 'Corcho de la investigación' })).toBeVisible()
    await expectHealthyLayout(app)
  })

  test('a joining detective updates the counter', async ({ app, backend }) => {
    await joinDisplay(app)
    await expect(app.getByRole('img', { name: /Detectives de servicio.*1 de servicio/ })).toBeVisible()
    backend.members.push({ id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE', registeredAt: '2026-12-06T18:06:00Z' })
    await backend.emit('member.joined', {})
    await expect(app.getByRole('img', { name: /Detectives de servicio.*2 de servicio/ })).toBeVisible()
  })

  test('the stage band follows hints, unlocked stages and the final question', async ({ app, backend }) => {
    // Answering the sound gate is controller input: the unlock moment (and the new stage behind it) waits up to 4 s.
    test.setTimeout(60_000)
    await joinDisplay(app)
    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })
    await expect(app.getByText('Pistas: 1 de 2')).toBeVisible()

    backend.stage = 1
    backend.revealedHints = 0
    await backend.emit('stage.unlocked', { stageId: 's2' })
    await expect(app.getByRole('heading', { name: 'El andén vacío' })).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('Etapa 2 de 3')).toBeVisible()
    await expect(app.getByText('¿Quién validó el billete de Elvira?')).toBeVisible()

    backend.stage = 2
    await backend.emit('stage.unlocked', { stageId: 's3' })
    await expect(app.getByText('Etapa 3 de 3')).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('¿Quién fue?').first()).toBeVisible()
  })

  test('a failed state read shows the error panel', async ({ app }) => {
    await app.goto('/display/join')
    await app.route(/\/v1\/api\/investigations\/[^/?]+\?seat=display$/, (route) => route.fulfill({ status: 500, json: { code: 'BOOM' } }))
    await typeDisplayCode(app)
    await expect(app.getByRole('alert')).toContainText('Tu mesa no responde')
    await expect(app.getByRole('button', { name: 'Volver a intentarlo' })).toBeVisible()
  })
})

test.describe('display view navigation', () => {
  test('the board is the first view; tabs, keys and arrows switch views', async ({ app }) => {
    await joinDisplay(app)
    await expect(app.getByRole('tablist', { name: 'Vistas del tablero' })).toBeVisible()
    await expect(tab(app, 'Corcho')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'false')

    await tab(app, 'Pruebas').click()
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('region', { name: 'Corcho de la investigación' })).toHaveCount(0)
    await expect(app.getByRole('tabpanel')).toBeVisible()

    await app.keyboard.press('1')
    await expect(tab(app, 'Corcho')).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('region', { name: 'Corcho de la investigación' })).toBeVisible()

    await app.keyboard.press('2')
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true')

    await tab(app, 'Pruebas').focus()
    await app.keyboard.press('ArrowLeft')
    await expect(tab(app, 'Corcho')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(app, 'Corcho')).toBeFocused()
    await app.keyboard.press('ArrowRight')
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(app, 'Pruebas')).toBeFocused()
  })

  test('arrow down enters the board and arrow up goes back to the tabs', async ({ app }) => {
    await joinDisplay(app)
    await expect(tab(app, 'Corcho')).toBeFocused()
    await expect(app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })).toBeVisible()
    // Down goes to what is on screen under the tab: the top-left card, not the first one in the data.
    await app.keyboard.press('ArrowDown')
    await expect(app.getByRole('button', { name: 'Ver las notas de Don Aurelio' })).toBeFocused()
    await app.keyboard.press('ArrowUp')
    await expect(tab(app, 'Corcho')).toBeFocused()
  })
})

test.describe('display character board', () => {
  test('pins every character and says when there are no notes', async ({ app }) => {
    await joinDisplay(app)
    for (const name of ['Elvira Montes', 'Ramón el revisor', 'Don Aurelio']) {
      await expect(app.getByRole('button', { name: `Ver las notas de ${name}` })).toBeVisible()
    }
    await expect(app.getByRole('heading', { name: 'Cuaderno' })).toBeVisible()
    await expect(app.getByText('Sin novedad.')).toBeVisible()
  })

  test('shows the notes of the board under their character and in the general sheet', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'La llamada fue a las 3:12', characterId: 'c1' }, { id: 'n2', text: 'Nadie vio el andén' })
    await joinDisplay(app)
    await expect(app.getByRole('list', { name: 'Notas de Elvira Montes' }).getByText('La llamada fue a las 3:12').first()).toBeVisible()
    await expect(app.getByText('Nadie vio el andén').first()).toBeVisible()
    await expect(app.getByText('Sin novedad.')).toHaveCount(0)
  })

  test('a note added by the lead appears live', async ({ app, backend }) => {
    await joinDisplay(app)
    await expect(app.getByText('Sin novedad.')).toBeVisible()
    backend.notes.push({ id: 'n3', text: 'El revisor mintió', characterId: 'c2' }, { id: 'n4', text: 'Revisar la cartera' })
    await backend.emit('board.noteAdded', { noteId: 'n3' })
    // New notes are written in by hand (a few seconds), so the words are checked as plain text, not as one match.
    await expect(app.getByRole('list', { name: 'Notas de Ramón el revisor' }).getByText('El revisor mintió').first()).toBeVisible()
    await expect(app.getByText('Revisar la cartera').first()).toBeVisible()

    backend.notes = []
    await backend.emit('board.noteRemoved', { noteId: 'n3' })
    // The screen-reader announcement keeps the words on purpose, so only the board and the notebook are checked.
    // A removal is peeled, crumpled and rubbed out (seconds), and the eraser leaves a hidden ghost of the words: count visible ones.
    await expect(app.locator('.dk-islands, .dk-book').getByText('El revisor mintió').filter({ visible: true })).toHaveCount(0, { timeout: 10_000 })
    await expect(app.locator('.dk-islands, .dk-book').getByText('Revisar la cartera').filter({ visible: true })).toHaveCount(0, { timeout: 10_000 })
    await expect(app.getByText('Sin novedad.')).toBeVisible()
  })

  test('opens one character full size and goes back with the button or Escape', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'La llamada fue a las 3:12', characterId: 'c1' })
    await joinDisplay(app)
    const opener = app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })
    await opener.click()

    const focus = app.getByRole('dialog', { name: 'Notas de Elvira Montes' })
    await expect(focus).toBeVisible()
    await expect(focus.getByText('La llamada fue a las 3:12')).toBeVisible()
    await expect(focus.getByRole('button', { name: 'Volver al corcho' })).toBeFocused()
    await focus.getByRole('button', { name: 'Volver al corcho' }).click()
    await expect(focus).toBeHidden()
    await expect(opener).toBeFocused()

    await app.getByRole('button', { name: 'Ver las notas de Don Aurelio' }).click()
    const empty = app.getByRole('dialog', { name: 'Notas de Don Aurelio' })
    await expect(empty.getByText('Ni una nota')).toBeVisible()
    // Escape is read on the window: make sure focus sits on the card (not, say, the docked phone) before pressing it.
    await expect(empty.getByRole('button', { name: 'Volver al corcho' })).toBeFocused()
    await app.keyboard.press('Escape')
    await expect(empty).toBeHidden()
  })

  test('a failed board read offers a retry', async ({ app, backend }) => {
    backend.failures[`GET /v1/api/investigations/${INVESTIGATION_ID}/board`] = { status: 500, code: 'BOOM' }
    await joinDisplay(app)
    await expect(app.getByRole('alert').filter({ hasText: 'No se ha podido leer el tablero.' })).toBeVisible({ timeout: QUERY_RETRY_TIMEOUT })

    backend.failures[`GET /v1/api/investigations/${INVESTIGATION_ID}/board`] = undefined
    await app.getByRole('button', { name: 'Volver a colgar el corcho' }).click()
    await expect(app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })).toBeVisible()
  })
})

test.describe('display takeovers', () => {
  // Answering the sound gate is controller input: the wall holds a takeover back for 4 s, then shows it.
  test.describe.configure({ timeout: 60_000 })

  test('a revealed hint arrives as a text from the Comisario on the case phone, not as a takeover', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })

    await expect(app.getByRole('button', { name: 'Comisario Mira la hora del registro.', exact: true })).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('Pista 1', { exact: true })).toHaveCount(0)
  })

  test('a revealed solution is shown to the room', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.solutionRevealed = true
    await backend.emit('stage.solutionRevealed', { stageId: 's1' })
    // The tape moment: the sheet is peeled open on the answer.
    await expect(app.getByText('Solución · Etapa 1 de 3')).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('Desde la cabina del andén 4.')).toBeVisible()
    // Its walkthrough is typed out under it, and stays whole on the sheet.
    await expect(app.locator('.moment__walk p').last().locator('span').first()).toHaveText(WALKTHROUGH[1], { timeout: 15_000 })
    expect(await app.locator('.moment__walk').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
    await app.keyboard.press('Escape')
    await expect(app.getByText('Desde la cabina del andén 4.')).toBeHidden()
  })

  test('nothing but the board and the evidences until the Lead opens the accusation', async ({ app, backend }) => {
    await joinDisplay(app)
    await expect(app.getByRole('tab')).toHaveCount(2)
    await expect(tab(app, 'Corcho')).toHaveAttribute('aria-selected', 'true')
    backend.stage = 2
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    await backend.emit('accusation.started')
    await expect(tab(app, 'Acusación')).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('list', { name: 'Sospechosos' }).getByRole('listitem')).toHaveCount(3)
    await expect(app.getByText('Quedan 3 intentos', { exact: true })).toBeVisible()
  })

  test('a wrong accusation greys out and stamps the accused, no matter which view is up', async ({ app, backend }) => {
    backend.stage = 2
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    await joinDisplay(app)
    await tab(app, 'Pruebas').click()
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true')
    backend.attemptsLeft = 2
    backend.accused = ['c1']
    await backend.emit('accusation.failed', { characterId: 'c1', attemptsLeft: 2 })
    await expect(tab(app, 'Acusación')).toHaveAttribute('aria-selected', 'true')
    const out = app.getByRole('listitem', { name: 'Elvira Montes, inocente' })
    await expect(out).toBeVisible()
    await expect(out.getByText('Inocente', { exact: true })).toBeVisible()
    await expect(app.getByText('Quedan 2 intentos', { exact: true })).toBeVisible()
    await expect(app.getByRole('listitem', { name: 'Ramón el revisor' })).toBeVisible()
  })

  test('the room can look at the board after a wrong guess and come back to the suspects', async ({ app, backend }) => {
    backend.stage = 2
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    backend.accused = ['c1']
    backend.attemptsLeft = 2
    await joinDisplay(app)
    await expect(tab(app, 'Acusación')).toHaveAttribute('aria-selected', 'true')
    await tab(app, 'Corcho').click()
    await expect(app.getByRole('list', { name: 'Sospechosos' })).toHaveCount(0)
    await app.keyboard.press('4')
    await expect(app.getByRole('listitem', { name: 'Elvira Montes, inocente' })).toBeVisible()
  })

  test('an unlocked stage brings up the evidences, then returns to the board', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.stage = 1
    backend.revealedHints = 0
    await backend.emit('stage.unlocked', { stageId: 's2' })
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true', { timeout: TAKEOVER_TIMEOUT })
    await expect(tab(app, 'Corcho')).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 })
  })

  test('replayed events change the numbers but never take over', async ({ app, backend }) => {
    // The gate stays up: no controller input, so a live event would show at once.
    await joinDisplay(app, 'keep')
    const before = stateReads(backend)
    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' }, true)
    backend.attemptsLeft = 2
    await backend.emit('accusation.failed', { characterId: 'c1' }, true)
    await expect.poll(() => stateReads(backend)).toBeGreaterThan(before)

    await expect(app.getByText('Pistas: 1 de 2')).toBeVisible()
    await expect(app.getByText('Pista 1', { exact: true })).toHaveCount(0)
    await expect(tab(app, 'Corcho')).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('display phone', () => {
  test('lies on the desk on its lock screen until something happens', async ({ app }) => {
    await joinDisplay(app)
    // On the wall it lies there locked, and picking it up unlocks it. A narrow screen only shows it once opened.
    if (['phone', 'tablet'].includes(viewportKind())) await openPhone(app)
    await expect(app.getByLabel('Pantalla de bloqueo').first()).toBeVisible()
    await expect(app.getByRole('button', { name: 'Responder' })).toHaveCount(0)
  })

  test('a live message wakes the phone and opens its conversation; the history is already there', async ({ app, backend }) => {
    // The route answers from this array, so pushing to it is "the phone received something".
    const entries: Entry[] = [message(1, 'Elvira Montes', 'Nos vemos en el andén')]
    await fakePhone(app, entries)
    await joinDisplay(app)
    await openPhone(app)

    entries.push(message(2, 'Don Aurelio', 'No digáis nada'))
    await backend.emit('phone.messageReceived', { number: 2 })
    await expect(app.getByText('No digáis nada').first()).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByRole('button', { name: 'Atrás' })).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
  })

  test('a live call rings and can be declined; a replayed call never rings', async ({ app, backend }) => {
    const entries: Entry[] = []
    await fakePhone(app, entries)
    await joinDisplay(app)
    await openPhone(app)

    entries.push(call(1, 'Ramón el revisor'))
    await backend.emit('phone.callReceived', { number: 1 }, true)
    await expect(app.getByRole('button', { name: 'Responder' })).toHaveCount(0)

    entries.push(call(2, 'Don Aurelio'))
    await backend.emit('phone.callReceived', { number: 2 })
    await expect(app.getByText('Llamada entrante')).toBeVisible()
    await expect(app.getByRole('button', { name: 'Responder' })).toBeVisible()
    await app.getByRole('button', { name: 'Rechazar' }).click()
    await expect(app.getByText('Llamada entrante')).toHaveCount(0)
  })

  test('a failed phone read says so', async ({ app }) => {
    await app.route(PHONE_URL, (route) => route.fulfill({ status: 500, json: { code: 'BOOM' } }))
    await joinDisplay(app)
    await openPhone(app)
    await expect(app.getByRole('alert').filter({ hasText: 'No se ha podido leer el teléfono.' })).toBeVisible({ timeout: QUERY_RETRY_TIMEOUT })
  })
})

test.describe('display ending', () => {
  /** The live finale waits out the input grace after the sound gate (4 s), lights the cell, then types the report. */
  const FINALE_TIMEOUT = 30_000
  /** The report once told: while it types, its text is also on the page whole, for screen readers. */
  const TOLD = '.report__body:not([aria-hidden]) > p'
  test.describe.configure({ timeout: 90_000 })
  test('a solved case lights the culprit on the suspects board and tells the walkthrough', async ({ app, backend }) => {
    backend.stage = 2
    backend.solutionRevealed = true
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    await joinDisplay(app)
    backend.status = 'FINISHED'
    await backend.emit('accusation.succeeded', { characterId: 'c3' })
    await backend.emit('investigation.ended', {})

    // The finale moment lights the culprit's cell, then types the report out: generous waits.
    const end = app.getByRole('region', { name: 'Caso cerrado' })
    await expect(end).toBeVisible({ timeout: FINALE_TIMEOUT })
    await expect(end.getByAltText('Culpable', { exact: true })).toBeVisible({ timeout: FINALE_TIMEOUT })
    await expect(end.getByText('Acertasteis al primer intento')).toBeVisible()
    await expect(app.getByRole('heading', { name: 'Sentencia' })).toBeVisible()
    await expect(app.locator(TOLD)).toHaveText(['Fue Elvira.'], { timeout: FINALE_TIMEOUT })
    await expect(app.getByText('Habéis resuelto el caso.')).toBeVisible()
    await expect(app.getByRole('tablist', { name: 'Vistas del tablero' })).toHaveCount(0)
    await expect(app.getByText('Sin conexión')).toHaveCount(0)
  })

  test('running out of attempts reveals the culprit with no celebration', async ({ app, backend }) => {
    backend.stage = 2
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    backend.accused = ['c1', 'c2']
    backend.attemptsLeft = 1
    await joinDisplay(app)
    backend.status = 'FINISHED'
    backend.attemptsLeft = 0
    backend.accused = ['c1', 'c2', 'c1']
    await backend.emit('accusation.attemptsExhausted', { characterId: 'c1' })
    await backend.emit('investigation.ended', {})

    const end = app.getByRole('region', { name: 'Caso sin resolver' })
    await expect(end).toBeVisible({ timeout: FINALE_TIMEOUT })
    await expect(end.getByText(/^Acusasteis a Elvira Montes/)).toBeVisible({ timeout: FINALE_TIMEOUT })
    await expect(app.locator(TOLD)).toHaveText(['Fue Elvira.'], { timeout: FINALE_TIMEOUT })
    await expect(app.getByText('Cayó, pero no gracias a vosotros.', { exact: true })).toBeVisible()
  })

  test('a case that ended before the wall opened keeps the closing stamp when nobody can say who did it', async ({ app, backend }) => {
    backend.status = 'FINISHED'
    await joinDisplay(app)
    await backend.emit('investigation.ended', {})
    const end = app.getByRole('region', { name: 'Caso cerrado' })
    await expect(end.getByText('Caso cerrado', { exact: true })).toBeVisible()
    await expect(app.getByRole('list', { name: 'Sospechosos' })).toHaveCount(0)
  })

  test('an abandoned investigation shows the "no longer active" panel and leads back to join', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.status = 'CANCELED'
    await backend.emit('investigation.canceled', {})

    await expect(app.getByRole('heading', { name: 'Caso cerrado' })).toBeVisible()
    await expect(app.getByText('Sin conexión')).toHaveCount(0) // the wall (and its lamp) is gone
    await app.getByRole('link', { name: 'Meter otro código' }).click()
    await app.waitForURL('**/display/join')
    await expect(app.getByLabel('Código del tablero')).toBeVisible()
  })
})

test.describe('display stream', () => {
  test('a dropped stream recovers by itself and keeps receiving events', async ({ app, backend }) => {
    await joinDisplay(app)
    await dropStream(app)
    await expect(app.getByText('Reconectando…')).toBeVisible()
    await expect(app.getByText('En directo')).toBeVisible({ timeout: 10_000 })

    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })
    await expect(app.getByText('Pistas: 1 de 2')).toBeVisible()
  })

  test('a drop when the seat was replaced shows the "screen closed" panel', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.status = 'CANCELED' // the state read answers 401 once the stream is gone
    await dropStream(app)
    await expect(app.getByRole('heading', { name: 'Tablero relevado del servicio' })).toBeVisible()
    await expect(app.getByRole('link', { name: 'Meter otro código' })).toBeVisible()
  })
})

test.describe('display, la escena inicial', () => {
  test('the waiting room shows the case and who is on duty, live, instead of the wall', async ({ app, backend }) => {
    await installIntro(app, backend)
    await joinDisplay(app)
    await expect(app.getByRole('heading', { name: 'El último tren a Chamartín' })).toBeVisible()
    await expect(app.getByText('Esperando la señal del inspector.')).toBeVisible()
    await expect(app.getByText('Escanead el pase del inspector para entrar')).toBeVisible()
    await expect(app.getByRole('tab')).toHaveCount(0)
    backend.members.push({ id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE', name: 'Lince Astuto', registeredAt: '2026-12-06T18:06:00Z' })
    await backend.emit('member.joined', {})
    await expect(app.getByText('Lince Astuto')).toBeVisible()
    await expect(app.getByText('Recién llegado')).toBeVisible()
    await expect(app.getByText('2 de servicio')).toBeVisible()
  })

  test('starting plays the film once, even if the start is told again, and stage 1 arrives after it', async ({ app, backend }) => {
    await stubFilm(app, 'allow')
    const intro = await installIntro(app, backend)
    await joinDisplay(app)
    await expect(app.getByText('Esperando la señal del inspector.')).toBeVisible()
    intro.phase = 'STARTED'
    intro.url = '/preview-intro.mp4'
    await backend.emit('investigation.introStarted', {})
    await expect(app.locator('video')).toBeVisible()
    await expect.poll(() => playsCalled(app)).toBe(1)
    await backend.emit('investigation.introStarted', {}, true)
    await backend.emit('investigation.introStarted', {})
    await expect(app.locator('video')).toBeVisible()
    expect(await playsCalled(app)).toBe(1)
    await app.locator('video').evaluate((el) => el.dispatchEvent(new Event('ended')))
    await expect(app.getByText('Central abre la etapa 1…')).toBeVisible()
    await expect.poll(() => intro.finished).toBe(1)
    intro.phase = 'GONE'
    await backend.emit('stage.unlocked', {})
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible({ timeout: 15_000 })
  })

  test('a refused autoplay asks for one press; a removed film waits for the Inspector\'s skip', async ({ app, backend }) => {
    await stubFilm(app, 'refuse')
    const intro = await installIntro(app, backend, { phase: 'STARTED', url: '/preview-intro.mp4' })
    await joinDisplay(app)
    await expect(app.getByRole('dialog', { name: 'Todo listo' })).toBeVisible()
    await app.getByRole('button', { name: 'Reproducir' }).click()
    await expect(app.getByRole('dialog', { name: 'Todo listo' })).toBeHidden()
    intro.phase = 'GONE'
    await backend.emit('stage.unlocked', {})
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible({ timeout: 15_000 })
  })

  test('without a film it says so and goes on when the Inspector skips', async ({ app, backend }) => {
    const intro = await installIntro(app, backend, { phase: 'STARTED' })
    await joinDisplay(app)
    await expect(app.getByRole('alert')).toContainText('La grabación no está disponible')
    intro.phase = 'GONE'
    await backend.emit('stage.unlocked', {})
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible({ timeout: 15_000 })
  })
})
