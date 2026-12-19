import type { Page } from '@playwright/test'
import { DISPLAY_CODE, INVESTIGATION_ID } from './support/backend'
import { viewportKind } from './support/checks'
import { expect, test } from './support/fixtures'
import { installIntro, stubFilm } from './support/intro'
import { remoteGaps } from './support/remote'
import { dropStream, joinDisplay, ticketDigits, typeDisplayCode } from './support/seats'

// Rules: docs/tv-remote.md. Remote inputs only here: no Tab, no click() on the screen under test.
const NONE = { unreachable: [], trapped: [] }

/** A TV's Back key: Playwright's keyboard has no name for it, so the page gets the event itself. */
const pressTvBack = (page: Page) => page.evaluate(() => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'GoBack', bubbles: true, cancelable: true })))

const DOCUMENTS = ['Billete validado', 'Cartera de Elvira', 'Registro de llamadas'].map((name, i) => ({
  id: `e${i + 1}`,
  name,
  stageId: 'st1',
  stageNumber: 1,
  documentUrl: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#e8e0d0"/></svg>')}`,
}))

// A half-loaded wall passes a remote check by having nothing to reach: every case waits for its controls first.
/** The board is up and the phone is free: it stays hidden while the arrival sheet covers the wall. */
async function openBoard(app: Page) {
  await joinDisplay(app)
  await expect(app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })).toBeVisible()
  await expect(app.getByRole('button', { name: 'Desbloquear' })).toBeVisible()
}

async function openEvidences(app: Page) {
  await openBoard(app)
  await app.keyboard.press('ArrowRight')
  await expect(app.getByRole('tab', { name: 'Pruebas' })).toBeFocused()
  await expect(app.getByRole('button', { name: /Registro de llamadas/ })).toBeVisible()
  await expect(app.getByRole('button', { name: 'Desbloquear' })).toBeHidden()
}

test.describe('display with a TV remote', () => {
  test.beforeEach(async ({ app }) => {
    test.skip(viewportKind() !== 'tv', 'remote rules apply to the TV viewport')
    // Positions are what the arrows follow: read them settled, not mid-slide.
    await app.emulateMedia({ reducedMotion: 'reduce' })
  })

  test('join: the arrows reach the whole keypad', async ({ app }) => {
    await app.goto('/display/join')
    await expect(app.getByRole('heading', { name: 'Ha entrado un caso' })).toBeVisible()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('sound gate: the arrows reach both answers', async ({ app }) => {
    await joinDisplay(app, 'keep')
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('arrival: the remote cannot cut it short or move the wall under it', async ({ app }) => {
    await app.emulateMedia({ reducedMotion: 'no-preference' })
    await joinDisplay(app, 'keep')
    await app.keyboard.press('Enter')
    const teletype = app.locator('.teletype')
    for (const key of ['ArrowRight', 'Enter', '2', 'Escape']) await app.keyboard.press(key)
    await expect(teletype).toBeVisible()
    await expect(teletype).toHaveCount(0, { timeout: 15_000 })
    const board = app.getByRole('tab', { name: 'Corcho' })
    await expect(board).toHaveAttribute('aria-selected', 'true')
    await expect(board).toBeFocused()
    await app.keyboard.press('ArrowRight')
    await expect(app.getByRole('tab', { name: 'Pruebas' })).toBeFocused()
  })

  // La escena inicial (docs/design-brief-intro.md): the waiting room, the film and its stops hold the remote with one control or none.
  test('opening scene, waiting room: focus rests on the sound button and the remote cannot leave it', async ({ app, backend }) => {
    await installIntro(app, backend)
    await joinDisplay(app)
    await expect(app.getByRole('heading', { name: 'El último tren a Chamartín' })).toBeVisible()
    await expect(app.getByRole('tab')).toHaveCount(0)
    const sound = app.getByRole('button', { name: /Sonido/ })
    await expect(sound).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
    for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', '2', 'Escape']) await app.keyboard.press(key)
    await pressTvBack(app)
    await expect(app.getByRole('heading', { name: 'El último tren a Chamartín' })).toBeVisible()
    await expect(sound).toBeFocused()
  })

  test('opening scene, film: nothing is focusable and no key does harm; the end waits dark for stage 1', async ({ app, backend }) => {
    await stubFilm(app, 'allow')
    const intro = await installIntro(app, backend, { phase: 'STARTED', url: '/preview-intro.mp4' })
    await joinDisplay(app)
    const film = app.locator('video')
    await expect(film).toBeVisible()
    await expect(app.locator('button, a[href], [tabindex]:not([tabindex="-1"])')).toHaveCount(0)
    for (const key of ['ArrowDown', 'ArrowLeft', 'Enter', '1', '2', 'Escape']) await app.keyboard.press(key)
    await pressTvBack(app)
    await expect(film).toBeVisible()
    await film.evaluate((el) => el.dispatchEvent(new Event('ended')))
    await expect(app.getByText('Central abre la etapa 1…')).toBeVisible()
    await expect.poll(() => intro.finished).toBe(1)
    intro.phase = 'GONE'
    await backend.emit('stage.unlocked', {})
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible({ timeout: 15_000 })
  })

  test('opening scene, "Todo listo": Reproducir is focused, reachable, and OK plays the film', async ({ app, backend }) => {
    await stubFilm(app, 'refuse')
    await installIntro(app, backend, { phase: 'STARTED', url: '/preview-intro.mp4' })
    await joinDisplay(app)
    const play = app.getByRole('button', { name: 'Reproducir' })
    await expect(play).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
    await app.keyboard.press('Enter')
    await expect(app.getByRole('dialog', { name: 'Todo listo' })).toBeHidden()
    await expect(app.locator('video')).toBeVisible()
  })

  test('opening scene, "La escena no aparece": focus rests on the sound button, Back stays', async ({ app, backend }) => {
    await installIntro(app, backend, { phase: 'STARTED' })
    await joinDisplay(app)
    await expect(app.getByRole('alert')).toContainText('La escena no aparece')
    await expect(app.getByRole('button', { name: /Sonido/ })).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
    await pressTvBack(app)
    await expect(app.getByRole('alert')).toBeVisible()
  })

  test('board: the arrows reach cards, sound and phone, and come back', async ({ app }) => {
    await openBoard(app)
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('evidences: the arrows reach every document and come back', async ({ app, backend }) => {
    backend.evidences = DOCUMENTS
    await openEvidences(app)
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('open document: the arrows reach zoom and close', async ({ app, backend }) => {
    backend.evidences = DOCUMENTS
    await openEvidences(app)
    await app.keyboard.press('ArrowDown')
    await app.keyboard.press('Enter')
    await expect(app.getByRole('dialog')).toBeVisible()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('join: the ticket never takes the focus, by arrows or by pointer', async ({ app }) => {
    await app.goto('/display/join')
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
    // A text field here would hand the remote to the TV's own keyboard, which Chromium cannot show.
    await expect(app.locator('.djoin').locator('input, textarea, [contenteditable]')).toHaveCount(0)
    for (const key of ['ArrowUp', 'ArrowLeft']) await app.keyboard.press(key)
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
    await app.locator('.djoin__ticket').click() // a remote with a pointer
    for (const key of ['ArrowRight', 'ArrowRight', 'Enter', '7']) await app.keyboard.press(key)
    await expect(ticketDigits(app)).toHaveText(/^\d7$/)
  })

  test('join: after a wrong code OK corrects it, and a digit starts a new one', async ({ app }) => {
    await app.goto('/display/join')
    await typeDisplayCode(app, '12345678')
    await expect(app.getByRole('alert')).toContainText('Código sin caso abierto')
    await expect(app.getByRole('button', { name: 'Borrar' })).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
    await app.keyboard.press('9')
    await expect(ticketDigits(app)).toHaveText('9')
  })

  test('join: a whole code typed with arrows and OK opens the wall', async ({ app }) => {
    await app.goto('/display/join')
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
    const focusedKey = () => app.evaluate(() => document.activeElement?.textContent ?? '')
    // The pad as it is drawn: two rows of five.
    const at = (digit: string) => ({ row: Math.floor(((Number(digit) + 9) % 10) / 5), column: ((Number(digit) + 9) % 10) % 5 })
    for (const digit of DISPLAY_CODE) {
      const from = at(await focusedKey())
      const to = at(digit)
      if (to.row !== from.row) await app.keyboard.press(to.row > from.row ? 'ArrowDown' : 'ArrowUp')
      for (let i = 0; i < Math.abs(to.column - from.column); i++) await app.keyboard.press(to.column > from.column ? 'ArrowRight' : 'ArrowLeft')
      expect(await focusedKey()).toBe(digit)
      await app.keyboard.press('Enter')
    }
    await app.waitForURL(`**/display/${INVESTIGATION_ID}`)
  })

  test('closed case: the way back to the join is focused, and OK takes it', async ({ app, backend }) => {
    await openBoard(app)
    backend.status = 'CANCELED'
    await backend.emit('investigation.canceled', {})
    const again = app.getByRole('link', { name: 'Meter otro código' })
    await expect(again).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
    await app.keyboard.press('Enter')
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
  })

  test('replaced board: the way back to the join is focused, and OK takes it', async ({ app, backend }) => {
    await openBoard(app)
    backend.status = 'CANCELED' // the seat is gone, with no word of why
    await dropStream(app)
    await expect(app.getByRole('heading', { name: 'Tablero relevado del servicio' })).toBeVisible()
    await expect(app.getByRole('link', { name: 'Meter otro código' })).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
    await app.keyboard.press('Enter')
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
  })

  test('phone: the arrows walk to it, OK opens it and Back leaves', async ({ app }) => {
    await openBoard(app)
    const unlock = app.getByRole('button', { name: 'Abrir el teléfono, tecla 3' })
    // Up to the tabs, up to the mute button, and down the column beside the board.
    await app.keyboard.press('ArrowUp')
    await expect(app.locator('.sound__button')).toBeFocused()
    for (let i = 0; i < 4 && !(await unlock.evaluate((el) => el === document.activeElement)); i++) await app.keyboard.press('ArrowDown')
    await expect(unlock).toBeFocused()
    await app.keyboard.press('Enter')
    await expect(app.getByRole('button', { name: 'Mensajes' })).toBeVisible()
    await pressTvBack(app)
    await expect(app.getByRole('tab', { selected: true })).toBeFocused()
  })

  test('phone: the arrows stay in it while it is up, and its X puts it away', async ({ app }) => {
    await openBoard(app)
    await app.keyboard.press('3')
    const phone = app.locator('section.phone')
    await expect(app.getByRole('button', { name: 'Llamadas' })).toBeFocused()
    const inPhone = () => phone.evaluate((el) => el.contains(document.activeElement))
    for (const key of ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp']) {
      for (let i = 0; i < 4; i++) {
        await app.keyboard.press(key)
        expect(await inPhone(), key).toBe(true)
      }
    }
    const away = app.getByRole('button', { name: 'Guardar el teléfono' })
    for (let i = 0; i < 4 && !(await away.evaluate((el) => el === document.activeElement)); i++) await app.keyboard.press(i % 2 ? 'ArrowUp' : 'ArrowRight')
    await expect(away).toBeFocused()
    await app.keyboard.press('Enter')
    await expect(phone).not.toHaveClass(/is-raised/)
    await expect(app.getByRole('tab', { selected: true })).toBeFocused()
  })

  test('character: a long list of notes is read with Up and Down, and the way back stays on screen', async ({ app, backend }) => {
    for (let i = 0; i < 30; i++) backend.notes.push({ id: `long${i}`, text: `Nota ${i}: dijo que dormía en casa, pero la llave estaba en su abrigo.`, characterId: 'c1' })
    await openBoard(app)
    const card = app.getByRole('button', { name: 'Ver las notas de Elvira Montes' })
    // Elvira hangs in the bottom row of the cork, under the other two.
    for (let i = 0; i < 4 && !(await card.evaluate((el) => el === document.activeElement)); i++) await app.keyboard.press('ArrowDown')
    await expect(card).toBeFocused()
    await app.keyboard.press('Enter')
    const back = app.getByRole('button', { name: 'Volver al corcho' })
    await expect(back).toBeFocused()
    await expect(back).toBeInViewport({ ratio: 1 })
    const at = () => app.locator('.dk-focus__notes').evaluate((el) => el.scrollTop)
    await app.keyboard.press('ArrowDown')
    const down = await at()
    expect(down).toBeGreaterThan(0)
    await app.keyboard.press('ArrowUp')
    expect(await at()).toBeLessThan(down)
    await app.keyboard.press('Enter')
    await expect(card).toBeFocused()
  })

  test('view keys: focus lands inside the view they open, from a tab, a card and the phone', async ({ app, backend }) => {
    backend.evidences = DOCUMENTS
    await openBoard(app)
    const proofs = app.getByRole('tab', { name: 'Pruebas' })
    const cork = app.getByRole('tab', { name: 'Corcho' })
    const paper = app.getByRole('button', { name: /Billete validado/ })
    await expect(cork).toBeFocused()
    await app.keyboard.press('2')
    await expect(proofs).toHaveAttribute('aria-selected', 'true')
    await expect(paper).toBeFocused()
    await app.keyboard.press('1')
    await expect(app.locator('.dk-polaroid:focus')).toBeVisible()
    await app.keyboard.press('ArrowDown')
    const card = await app.locator('.dk-polaroid:focus').getAttribute('aria-label')
    await app.keyboard.press('2')
    await expect(paper).toBeFocused()
    await app.keyboard.press('3')
    await expect(app.getByRole('button', { name: 'Llamadas', exact: true })).toBeFocused()
    await app.keyboard.press('1')
    await expect(cork).toHaveAttribute('aria-selected', 'true')
    // Back on the card it was left on.
    await expect(app.getByRole('button', { name: card! })).toBeFocused()
    await expect(app.locator('section.phone')).not.toHaveClass(/is-raised/)
  })

  test('board: sideways arrows never leave the portraits, and Up from the top goes to the tab', async ({ app }) => {
    await openBoard(app)
    await app.keyboard.press('1')
    const onCard = () => app.evaluate(() => document.activeElement?.classList.contains('dk-polaroid'))
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      for (let i = 0; i < 5; i++) {
        await app.keyboard.press(key)
        expect(await onCard(), key).toBe(true)
      }
    }
    for (let i = 0; i < 3 && (await onCard()); i++) await app.keyboard.press('ArrowUp')
    await expect(app.getByRole('tab', { name: 'Corcho' })).toBeFocused()
  })

  test('a TV that names its keys its own way: arrows and number keys still work', async ({ app }) => {
    await app.goto('/display/join?keys')
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
    const press = (keyCode: number) =>
      app.evaluate((code) => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: code, bubbles: true, cancelable: true })), keyCode)
    await press(53)
    await press(55)
    await expect(ticketDigits(app)).toHaveText('57')
    await press(40)
    await expect(app.getByRole('button', { name: '6', exact: true })).toBeFocused()
    await expect(app.getByText(/keyCode=40/)).toBeVisible()
  })

  test('the performance readout follows onto the wall, takes no focus and measures the remote', async ({ app }) => {
    // With motion on: under reduced motion the ticket does not print, so there is nothing to measure.
    await app.emulateMedia({ reducedMotion: 'no-preference' })
    await app.goto('/display/join?perf')
    const readout = app.locator('.perfprobe')
    await expect(readout).toContainText('aquí saldrán las medidas')
    await typeDisplayCode(app)
    await app.waitForURL(/\/display\/(?!join)/)
    await expect(app.getByRole('dialog', { name: '¿Con sonido?' })).toBeVisible()
    await app.keyboard.press('ArrowRight')
    await app.keyboard.press('Enter')
    await expect(app.locator('.teletype')).toHaveCount(0, { timeout: 15_000 })
    await expect(readout).toContainText('Mensaje: impresión')
    await app.emulateMedia({ reducedMotion: 'reduce' })
    await app.keyboard.press('ArrowDown')
    await expect(app.locator('.dk-polaroid:focus')).toBeVisible()
    await expect(readout).toContainText('Cambiar de retrato')
    await expect(readout.locator('button, a, [tabindex]')).toHaveCount(0)
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('the browser going back closes what is open and never leaves the wall', async ({ app }) => {
    await openBoard(app)
    const wall = app.url()
    await app.keyboard.press('ArrowDown')
    await app.keyboard.press('Enter')
    await expect(app.getByRole('dialog')).toBeVisible()
    await app.goBack()
    await expect(app.getByRole('dialog')).toBeHidden()
    expect(app.url()).toBe(wall)
    await app.keyboard.press('ArrowUp')
    await app.goBack()
    expect(app.url()).toBe(wall)
    await expect(app.getByRole('tab', { name: 'Corcho' })).toBeVisible()
  })

  test('phone: the 3 key opens it from the evidences, and Back leaves', async ({ app, backend }) => {
    backend.evidences = DOCUMENTS
    await openEvidences(app)
    // Fully put away first: a phone still on its way out takes the focus either way.
    await expect(app.locator('.ph-device')).toBeHidden()
    await app.keyboard.press('3')
    await expect(app.getByRole('button', { name: 'Llamadas', exact: true })).toBeFocused()
    await pressTvBack(app)
    await expect(app.getByRole('tab', { name: 'Pruebas' })).toBeFocused()
  })

  test('phone: the 3 key raises it and lowers it again, keeping its screen on the way down', async ({ app }) => {
    await openBoard(app)
    const phone = app.locator('section.phone')
    await app.keyboard.press('3')
    await expect(phone).toHaveClass(/is-raised/)
    await expect(app.getByRole('button', { name: 'Mensajes' })).toBeVisible()
    await app.keyboard.press('3')
    await expect(phone).not.toHaveClass(/is-raised/)
    await expect(app.getByRole('button', { name: 'Desbloquear' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Abrir el teléfono, tecla 3' })).toBeVisible()
    await app.keyboard.press('3')
    await expect(phone).toHaveClass(/is-raised/)
  })

  test('new stage: the evidences go up behind the tape, and focus rests on their tab', async ({ app, backend }) => {
    await app.emulateMedia({ reducedMotion: 'no-preference' })
    await openBoard(app)
    backend.stage = 1
    await backend.emit('stage.unlocked', { stageId: 's2' })
    const evidences = app.getByRole('tab', { name: /Pruebas/ })
    await expect(app.locator('.moment--unlock')).toBeVisible({ timeout: 10_000 })
    await expect(evidences).toHaveAttribute('aria-selected', 'true', { timeout: 10_000 })
    await expect(app.locator('.moment')).toHaveCount(0, { timeout: 10_000 })
    await expect(evidences).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('accusation: the suspects go up behind the tape, and focus rests on their tab', async ({ app, backend }) => {
    await app.emulateMedia({ reducedMotion: 'no-preference' })
    await openBoard(app)
    backend.stage = 2
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    await backend.emit('accusation.started', {})
    await expect(app.locator('.moment__hero')).toBeVisible()
    await expect(app.locator('.acc')).toHaveCount(1, { timeout: 10_000 })
    await expect(app.locator('.moment')).toHaveCount(0, { timeout: 10_000 })
    await expect(app.getByRole('tab', { name: /Acusación/ })).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('solution: a long walkthrough is read back with Up and Down, and OK closes it', async ({ app, backend }) => {
    // Every paragraph of a text that scrolls waits to be read: many short ones, on a clock that can be wound on.
    await app.clock.install()
    backend.walkthrough = Array.from({ length: 14 }, (_, i) => `Paso ${i + 1}: la cabina queda detrás de la taquilla.`)
    await openBoard(app)
    backend.solutionRevealed = true
    await backend.emit('stage.solutionRevealed', { stageId: 's1' })
    const walk = app.locator('.moment__walk')
    const close = app.getByRole('button', { name: 'Cerrar · OK' })
    await expect(close).toBeFocused({ timeout: 10_000 })
    expect(await remoteGaps(app)).toEqual(NONE)
    await expect
      .poll(async () => {
        await app.clock.runFor(3_000)
        return walk.getAttribute('data-told')
      }, { timeout: 20_000, intervals: [50] })
      .toBe('')
    const at = () => walk.evaluate((el) => el.scrollTop)
    const end = await at()
    expect(end).toBeGreaterThan(0)
    await app.keyboard.press('ArrowUp')
    expect(await at()).toBeLessThan(end)
    await expect(close).toBeFocused()
    await app.keyboard.press('ArrowDown')
    expect(await at()).toBe(end)
    await app.keyboard.press('Enter')
    await expect(walk).toBeHidden()
    await expect(app.getByRole('tab', { selected: true })).toBeFocused()
  })

  test('solved case: something keeps the focus while only the cell is lit, then the arrows reach the report', async ({ app, backend }) => {
    test.setTimeout(60_000)
    await app.emulateMedia({ reducedMotion: 'no-preference' })
    backend.stage = 2
    backend.accusationStartedAt = '2026-12-06T19:00:00Z'
    await joinDisplay(app)
    backend.status = 'FINISHED'
    await backend.emit('accusation.succeeded', { characterId: 'c3' })
    await backend.emit('investigation.ended', {})
    const light = app.locator('.cell-light')
    await expect(light).toHaveAttribute('data-step', 'lamp', { timeout: 30_000 })
    const sound = app.locator('.sound__button')
    await expect(sound).toBeFocused()
    await expect(light).toHaveCount(0, { timeout: 5_000 })
    const leave = app.getByRole('button', { name: 'Volver al inicio' })
    await expect(leave).toBeFocused()
    await app.keyboard.press('ArrowDown')
    await expect(app.locator('.report__body')).toBeFocused()
    await app.keyboard.press('ArrowUp')
    await expect(leave).toBeFocused()
  })

  test('finished case: the arrows reach all that is on screen, from the way out', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.status = 'FINISHED'
    await backend.emit('investigation.ended', {})
    // The phone slides off a finished case: until it has gone, its circle would count as a control.
    await expect(app.getByRole('button', { name: 'Abrir el teléfono, tecla 3' })).toBeHidden()
    await expect(app.getByRole('button', { name: 'Volver al inicio' })).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('finished case: OK asks before leaving, Back stays, confirming goes to the join', async ({ app, backend }) => {
    await joinDisplay(app)
    backend.status = 'FINISHED'
    await backend.emit('investigation.ended', {})
    const leave = app.getByRole('button', { name: 'Volver al inicio' })
    await expect(leave).toBeFocused()
    await app.keyboard.press('Enter')
    const dialog = app.getByRole('dialog', { name: '¿Salir de este caso?' })
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
    await app.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(leave).toBeFocused()
    await app.keyboard.press('Enter')
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await app.keyboard.press('ArrowRight')
    await app.keyboard.press('Enter')
    await expect(app.getByRole('button', { name: '1', exact: true })).toBeFocused()
  })
})
