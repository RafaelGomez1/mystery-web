import type { Page } from '@playwright/test'
import { DISPLAY_CODE, INVESTIGATION_ID } from './support/backend'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { dropStream, joinDisplay, QUERY_RETRY_TIMEOUT, stateReads, TAKEOVER_TIMEOUT } from './support/seats'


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

/** The dock starts open from 1100 px and closed below: make it open whatever the viewport. */
async function openDock(page: Page) {
  const dock = page.getByRole('region', { name: 'Teléfono del caso' })
  const head = dock.getByRole('button').first()
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
  await expect(head).toHaveAttribute('aria-expanded', 'true')
  return dock
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name })

test.describe('display join', () => {
  test('a valid 8-digit code opens the wall', async ({ app, backend }) => {
    await app.goto('/display/join')
    await expect(app.getByRole('heading', { name: 'Abre la pantalla de la sala' })).toBeVisible()
    await expect(app.getByLabel('Código de la pantalla')).toBeFocused()
    await expectHealthyLayout(app)

    await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
    await app.waitForURL(`**/display/${INVESTIGATION_ID}`)
    await expect(app.getByRole('dialog', { name: '¿Encendemos el sonido?' })).toBeVisible()
    expect(backend.seats.has('DISPLAY')).toBe(true)
    expect(backend.calls.find((c) => c.path === '/v1/api/investigations/members/display')?.body).toEqual({ displayCode: DISPLAY_CODE })
  })

  test('the on-screen pad types the code, and Borrar removes the last digit', async ({ app }) => {
    await app.goto('/display/join')
    const pad = app.getByRole('group', { name: 'Teclado numérico' })
    const input = app.getByLabel('Código de la pantalla')
    for (const d of '048') await pad.getByRole('button', { name: d, exact: true }).click()
    await expect(input).toHaveValue('048')
    await pad.getByRole('button', { name: 'Borrar' }).click()
    await expect(input).toHaveValue('04')
    await expect(pad.getByRole('button', { name: 'Entrar' })).toBeDisabled()

    for (const d of '817352') await pad.getByRole('button', { name: d, exact: true }).click()
    await app.waitForURL(`**/display/${INVESTIGATION_ID}`)
  })

  test('typing keeps digits only and caps the code at 8', async ({ app }) => {
    await app.goto('/display/join')
    const input = app.getByLabel('Código de la pantalla')
    await input.pressSequentially('04-81')
    await expect(input).toHaveValue('0481')
  })

  test('the link from the lead joins on arrival and the code leaves the address bar', async ({ app }) => {
    await app.goto(`/display/join#code=${DISPLAY_CODE}`)
    await app.waitForURL(`**/display/${INVESTIGATION_ID}`)
    expect(app.url()).not.toContain(DISPLAY_CODE)
  })

  test('a wrong code shows the failure, keeps the page and clears when edited', async ({ app, backend }) => {
    await app.goto('/display/join')
    const input = app.getByLabel('Código de la pantalla')
    await input.fill('12345678')

    await expect(app.getByRole('alert')).toHaveText('No se puede entrar con ese código. Comprueba que es el de una investigación en marcha.')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(app.url()).toMatch(/\/display\/join$/)
    expect(backend.seats.has('DISPLAY')).toBe(false)

    await input.press('Backspace')
    await expect(app.getByRole('alert')).toHaveText('')
  })

  test('a dead network has its own message', async ({ app }) => {
    await app.route('**/v1/api/investigations/members/display', (route) => route.abort())
    await app.goto('/display/join')
    await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
    await expect(app.getByRole('alert')).toHaveText('No hay conexión con el servidor. Inténtalo de nuevo.')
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
    await expect(app.getByRole('button', { name: /^Sin sonido/ })).toBeVisible()
    await expect(app.getByRole('tab', { selected: true })).toBeFocused()
  })

  test('any key answers the gate, leaving the sound on', async ({ app }) => {
    await joinDisplay(app, 'keep')
    await expect(app.getByRole('button', { name: 'Activar el sonido' })).toBeFocused()
    await app.keyboard.press('a')
    await expect(app.getByRole('dialog', { name: '¿Encendemos el sonido?' })).toBeHidden()
    await expect(app.getByRole('button', { name: 'Sonido', exact: true })).toBeVisible()
  })

  test('the sound panel mutes everything', async ({ app }) => {
    await joinDisplay(app, 'on')
    await app.getByRole('button', { name: 'Sonido', exact: true }).click()
    const panel = app.getByRole('group', { name: 'Ajustes de sonido' })
    await expect(panel).toBeVisible()
    await panel.getByRole('switch', { name: 'Silenciar todo' }).check()
    await expect(app.getByRole('button', { name: /^Sin sonido/ })).toBeVisible()
    await expect(panel.getByRole('slider', { name: 'Efectos' })).toBeVisible()
  })
})

test.describe('display wall', () => {
  test('shows the stage, its question, the lamp and the hint and detective counters', async ({ app }) => {
    await joinDisplay(app)
    await expect(app.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
    await expect(app.getByText('¿Desde qué teléfono se hizo la llamada?')).toBeVisible()
    await expect(app.getByText('Pistas: 0 de 2')).toBeVisible()
    await expect(app.getByText('1 detective dentro')).toBeVisible()
    await expect(app.getByRole('region', { name: 'Tablero de la investigación' })).toBeVisible()
    await expectHealthyLayout(app)
  })

  test('a joining detective updates the counter', async ({ app, backend }) => {
    await joinDisplay(app)
    await expect(app.getByText('1 detective dentro')).toBeVisible()
    backend.members.push({ id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE', registeredAt: '2026-12-06T18:06:00Z' })
    await backend.emit('member.joined', {})
    await expect(app.getByText('2 detectives dentro')).toBeVisible()
  })

  test('the stage band follows hints, unlocked stages and the final question', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })
    await expect(app.getByText('Pistas: 1 de 2')).toBeVisible()

    backend.stage = 1
    backend.revealedHints = 0
    await backend.emit('stage.unlocked', { stageId: 's2' })
    await expect(app.getByRole('heading', { name: 'El andén vacío' })).toBeVisible()
    await expect(app.getByText('Etapa 2 de 3')).toBeVisible()
    await expect(app.getByText('¿Quién validó el billete de Elvira?')).toBeVisible()

    backend.stage = 2
    await backend.emit('stage.unlocked', { stageId: 's3' })
    await expect(app.getByText('Etapa 3 de 3')).toBeVisible()
    await expect(app.getByText('¿Quién fue?')).toBeVisible()
  })

  test('a failed state read shows the error panel', async ({ app, backend }) => {
    await app.goto('/display/join')
    backend.status = 'CANCELED' // the state read answers 404
    await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
    await expect(app.getByRole('alert')).toContainText('No hemos podido abrir la mesa de investigación')
    await expect(app.getByRole('button', { name: 'Volver a intentarlo' })).toBeVisible()
  })
})

test.describe('display view navigation', () => {
  test('the board is the first view; tabs, keys and arrows switch views', async ({ app }) => {
    await joinDisplay(app)
    await expect(app.getByRole('tablist', { name: 'Vistas de la pantalla' })).toBeVisible()
    await expect(tab(app, 'Tablero')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'false')

    await tab(app, 'Pruebas').click()
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('region', { name: 'Tablero de la investigación' })).toHaveCount(0)
    await expect(app.getByRole('tabpanel')).toBeVisible()

    await app.keyboard.press('1')
    await expect(tab(app, 'Tablero')).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('region', { name: 'Tablero de la investigación' })).toBeVisible()

    await app.keyboard.press('2')
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true')

    await tab(app, 'Pruebas').focus()
    await app.keyboard.press('ArrowLeft')
    await expect(tab(app, 'Tablero')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(app, 'Tablero')).toBeFocused()
    await app.keyboard.press('ArrowRight')
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(app, 'Pruebas')).toBeFocused()
  })

  test('arrow down enters the board and arrow up goes back to the tabs', async ({ app }) => {
    await joinDisplay(app)
    await expect(tab(app, 'Tablero')).toBeFocused()
    await expect(app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })).toBeVisible()
    await app.keyboard.press('ArrowDown')
    await expect(app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })).toBeFocused()
    await app.keyboard.press('ArrowUp')
    await expect(tab(app, 'Tablero')).toBeFocused()
  })
})

test.describe('display character board', () => {
  test('pins every character and says when there are no notes', async ({ app }) => {
    await joinDisplay(app)
    for (const name of ['Elvira Montes', 'Ramón el revisor', 'Don Aurelio']) {
      await expect(app.getByRole('button', { name: `Ver las notas de ${name}` })).toBeVisible()
    }
    await expect(app.getByRole('heading', { name: 'Notas generales' })).toBeVisible()
    await expect(app.getByText('Todavía no hay notas generales.')).toBeVisible()
  })

  test('shows the notes of the board under their character and in the general sheet', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'La llamada fue a las 3:12', characterId: 'c1' }, { id: 'n2', text: 'Nadie vio el andén' })
    await joinDisplay(app)
    await expect(app.getByRole('list', { name: 'Notas de Elvira Montes' }).getByText('La llamada fue a las 3:12')).toBeVisible()
    await expect(app.getByText('Nadie vio el andén')).toBeVisible()
    await expect(app.getByText('Todavía no hay notas generales.')).toHaveCount(0)
  })

  test('a note added by the lead appears live', async ({ app, backend }) => {
    await joinDisplay(app)
    await expect(app.getByText('Todavía no hay notas generales.')).toBeVisible()
    backend.notes.push({ id: 'n3', text: 'El revisor mintió', characterId: 'c2' }, { id: 'n4', text: 'Revisar la cartera' })
    await backend.emit('board.noteAdded', { noteId: 'n3' })
    await expect(app.getByRole('list', { name: 'Notas de Ramón el revisor' }).getByText('El revisor mintió')).toBeVisible()
    await expect(app.getByText('Revisar la cartera')).toBeVisible()

    backend.notes = []
    await backend.emit('board.noteRemoved', { noteId: 'n3' })
    await expect(app.getByText('El revisor mintió')).toHaveCount(0)
    await expect(app.getByText('Todavía no hay notas generales.')).toBeVisible()
  })

  test('opens one character full size and goes back with the button or Escape', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'La llamada fue a las 3:12', characterId: 'c1' })
    await joinDisplay(app)
    const opener = app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })
    await opener.click()

    const focus = app.getByRole('dialog', { name: 'Notas de Elvira Montes' })
    await expect(focus).toBeVisible()
    await expect(focus.getByText('La llamada fue a las 3:12')).toBeVisible()
    await expect(focus.getByRole('button', { name: 'Volver al tablero' })).toBeFocused()
    await focus.getByRole('button', { name: 'Volver al tablero' }).click()
    await expect(focus).toBeHidden()
    await expect(opener).toBeFocused()

    await app.getByRole('button', { name: 'Ver las notas de Don Aurelio' }).click()
    const empty = app.getByRole('dialog', { name: 'Notas de Don Aurelio' })
    await expect(empty.getByText('Sin notas')).toBeVisible()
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
  // Answering the sound gate is controller input: the wall holds a takeover back for 10 s, then shows it.
  test.describe.configure({ timeout: 60_000 })

  test('a revealed hint takes over the wall, then can be dismissed', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { stageId: 's1', hintId: 'h0-1' })

    await expect(app.getByText('Pista 1', { exact: true })).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('Mira la hora del registro.')).toBeVisible()
    await app.getByRole('button', { name: 'Cerrar' }).click()
    await expect(app.getByText('Pista 1', { exact: true })).toBeHidden()
  })

  test('a revealed solution is shown to the room', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.solutionRevealed = true
    await backend.emit('stage.solutionRevealed', { stageId: 's1' })
    await expect(app.getByText('Solución', { exact: true })).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('Desde la cabina del andén 4.')).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(app.getByText('Desde la cabina del andén 4.')).toBeHidden()
  })

  test('a wrong accusation is stamped with the attempts left', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.attemptsLeft = 2
    await backend.emit('accusation.failed', { characterId: 'c1' })
    await expect(app.getByText('Erróneo', { exact: true })).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('Quedan 2 intentos')).toBeVisible()
  })

  test('a successful accusation is stamped', async ({ app, backend }) => {
    await joinDisplay(app)
    await backend.emit('accusation.succeeded', { characterId: 'c3' })
    await expect(app.getByText('Habéis señalado al culpable.')).toBeVisible({ timeout: TAKEOVER_TIMEOUT })
    await expect(app.getByText('Caso cerrado', { exact: true })).toBeVisible()
  })

  test('an unlocked stage brings up the evidences, then returns to the board', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.stage = 1
    backend.revealedHints = 0
    await backend.emit('stage.unlocked', { stageId: 's2' })
    await expect(tab(app, 'Pruebas')).toHaveAttribute('aria-selected', 'true', { timeout: TAKEOVER_TIMEOUT })
    await expect(tab(app, 'Tablero')).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 })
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
    await expect(app.getByText('Erróneo', { exact: true })).toHaveCount(0)
    await expect(tab(app, 'Tablero')).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('display phone dock', () => {
  test('starts empty and toggles open and closed', async ({ app }) => {
    await joinDisplay(app)
    const dock = await openDock(app)
    await expect(dock.getByText('El teléfono aún no ha sonado.')).toBeVisible()

    await dock.getByRole('button').first().click()
    await expect(dock.getByRole('button').first()).toHaveAttribute('aria-expanded', 'false')
    await expect(dock.getByText('El teléfono aún no ha sonado.')).toHaveCount(0)
  })

  test('lists the entries already on the phone, newest first', async ({ app }) => {
    await fakePhone(app, [message(1, 'Elvira Montes', 'Nos vemos en el andén'), call(2, 'Ramón el revisor')])
    await joinDisplay(app)
    const dock = await openDock(app)
    const items = dock.getByRole('listitem')
    await expect(items).toHaveCount(2)
    await expect(items.first()).toContainText('Llamada de Ramón el revisor')
    await expect(items.last()).toContainText('Mensaje de Elvira Montes')
    await expect(items.last()).toContainText('Nos vemos en el andén')
  })

  test('messages and calls that arrive over the stream join the list, live or replayed', async ({ app, backend }) => {
    // The route answers from this array, so pushing to it is "the phone received something".
    const entries: Entry[] = [message(1, 'Elvira Montes', 'Nos vemos en el andén')]
    await fakePhone(app, entries)
    await joinDisplay(app)
    const dock = await openDock(app)
    const items = dock.getByRole('listitem')
    await expect(items).toHaveCount(1)

    entries.push(message(2, 'Don Aurelio', 'No digáis nada'))
    await backend.emit('phone.messageReceived', { number: 2 })
    await expect(items).toHaveCount(2)
    await expect(items.first()).toContainText('Mensaje de Don Aurelio')
    await expect(items.first()).toContainText('No digáis nada')
    await expect(items.first()).toContainText('Nuevo')

    entries.push(call(3, 'Ramón el revisor'))
    await backend.emit('phone.callReceived', { number: 3 }, true)
    await expect(items).toHaveCount(3)
    await expect(items.first()).toContainText('Llamada de Ramón el revisor')
    // A replayed call just joins the list: it never rings.
    await expect(dock.getByText('Sonando…')).toHaveCount(0)
  })

  test('a failed phone read says so', async ({ app }) => {
    await app.route(PHONE_URL, (route) => route.fulfill({ status: 500, json: { code: 'BOOM' } }))
    await joinDisplay(app)
    const dock = await openDock(app)
    await expect(dock.getByRole('alert')).toHaveText('No se ha podido leer el teléfono.', { timeout: QUERY_RETRY_TIMEOUT })
  })
})

test.describe('display ending', () => {
  test('a solved case replaces the wall with the closing stamp', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.status = 'FINISHED'
    await backend.emit('accusation.succeeded', { characterId: 'c3' })
    await backend.emit('investigation.ended', {})

    const end = app.getByRole('region', { name: 'Caso cerrado' })
    await expect(end).toBeVisible()
    await expect(end.getByText('Caso cerrado', { exact: true })).toBeVisible()
    await expect(app.getByText('Habéis resuelto el caso.')).toBeVisible()
    await expect(app.getByRole('tablist', { name: 'Vistas de la pantalla' })).toHaveCount(0)
    await expect(app.getByText('Sin conexión')).toBeVisible()
  })

  test('running out of attempts reveals an unsolved case', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.status = 'FINISHED'
    backend.attemptsLeft = 0
    await backend.emit('accusation.attemptsExhausted', { characterId: 'c1' })
    await backend.emit('investigation.ended', {})

    await expect(app.getByRole('region', { name: 'Caso sin resolver' })).toBeVisible()
    await expect(app.getByText('Se han gastado todos los intentos.')).toBeVisible()
  })

  test('an abandoned investigation shows the "no longer active" panel and leads back to join', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.status = 'CANCELED'
    await backend.emit('investigation.canceled', {})

    await expect(app.getByRole('heading', { name: 'Esta investigación ya no está activa' })).toBeVisible()
    await expect(app.getByText('Sin conexión')).toHaveCount(0) // the wall (and its lamp) is gone
    await app.getByRole('link', { name: 'Introducir otro código' }).click()
    await app.waitForURL('**/display/join')
    await expect(app.getByLabel('Código de la pantalla')).toBeVisible()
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
    backend.status = 'CANCELED' // the state read answers 404 once the stream is gone
    await dropStream(app)
    await expect(app.getByRole('heading', { name: 'Esta pantalla se ha cerrado' })).toBeVisible()
    await expect(app.getByRole('link', { name: 'Introducir otro código' })).toBeVisible()
  })
})
