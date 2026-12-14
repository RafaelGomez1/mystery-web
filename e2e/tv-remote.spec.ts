import type { Page } from '@playwright/test'
import { viewportKind } from './support/checks'
import { expect, test } from './support/fixtures'
import { remoteGaps } from './support/remote'
import { joinDisplay } from './support/seats'

// Rules: docs/tv-remote.md. Remote inputs only here: no Tab, no click() on the screen under test.
const NONE = { unreachable: [], trapped: [] }

/** A TV's Back key: Playwright's keyboard has no name for it, so the page gets the event itself. */
const pressTvBack = (page: Page) => page.evaluate(() => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'GoBack', bubbles: true, cancelable: true })))

test.describe('display with a TV remote', () => {
  test.beforeEach(async ({ app }) => {
    test.skip(viewportKind() !== 'tv', 'remote rules apply to the TV viewport')
    // Positions are what the arrows follow: read them settled, not mid-slide.
    await app.emulateMedia({ reducedMotion: 'reduce' })
  })

  test('join: the arrows reach the whole keypad', async ({ app }) => {
    await app.goto('/display/join')
    await expect(app.getByRole('heading', { name: 'Conectar el tablero' })).toBeVisible()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('sound gate: the arrows reach both answers', async ({ app }) => {
    await joinDisplay(app, 'keep')
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('board: the arrows reach cards, sound and phone, and come back', async ({ app }) => {
    await joinDisplay(app)
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('evidences: the arrows reach every document and come back', async ({ app }) => {
    await joinDisplay(app)
    await app.keyboard.press('ArrowRight')
    await expect(app.getByRole('tab', { name: 'Pruebas' })).toBeFocused()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('open document: the arrows reach zoom and close', async ({ app }) => {
    await joinDisplay(app)
    await app.keyboard.press('ArrowRight')
    await app.keyboard.press('ArrowDown')
    await app.keyboard.press('Enter')
    await expect(app.getByRole('dialog')).toBeVisible()
    expect(await remoteGaps(app)).toEqual(NONE)
  })

  test('join: the code can be typed with arrows and OK', async ({ app }) => {
    await app.goto('/display/join')
    await expect(app.getByLabel('Código del tablero')).toBeFocused()
    await app.keyboard.press('ArrowDown')
    await expect(app.getByRole('group', { name: /Teclado/ }).locator(':focus')).toBeVisible()
    await app.keyboard.press('Enter')
    await expect(app.getByLabel('Código del tablero')).toHaveValue(/^\d$/)
  })

  test('phone: the arrows walk to it, OK opens it and Back leaves', async ({ app }) => {
    await joinDisplay(app)
    await app.keyboard.press('ArrowDown')
    const unlock = app.getByRole('button', { name: 'Desbloquear' })
    for (let i = 0; i < 6 && !(await unlock.evaluate((el) => el === document.activeElement)); i++) await app.keyboard.press('ArrowRight')
    await expect(unlock).toBeFocused()
    await app.keyboard.press('Enter')
    await expect(app.getByRole('button', { name: 'Mensajes' })).toBeVisible()
    await pressTvBack(app)
    await pressTvBack(app)
    await expect(app.getByRole('tab', { selected: true })).toBeFocused()
  })
})
