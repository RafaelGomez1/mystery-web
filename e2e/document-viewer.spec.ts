import type { CDPSession, Locator, Page } from '@playwright/test'
import type { FakeBackend } from './support/backend'
import { expectHealthyLayout } from './support/checks'
import { expect, test } from './support/fixtures'
import { openDesk, openSection } from './support/lead'
import { joinDetective } from './support/seats'

// The touch viewer of the Lead and the detectives. The Display's own viewer is covered by tv-remote.spec.ts.

const doc = (id: string, name: string, w: number, h: number) => ({
  id,
  name,
  stageId: 's1',
  stageNumber: 1,
  documentUrl: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#ccc"/></svg>`)}`,
})

const SEATS: Record<'Lead' | 'Detective', (page: Page) => Promise<void>> = {
  Lead: async (page) => {
    await openDesk(page)
    await openSection(page, 'Pruebas')
  },
  Detective: joinDetective,
}

async function openReceipt(page: Page, backend: FakeBackend, seat: keyof typeof SEATS) {
  backend.evidences = [doc('e1', 'Ticket del café', 200, 620), doc('e2', 'Plano de la estación', 960, 540)]
  await SEATS[seat](page)
  await page.getByRole('button', { name: /Doc 01/ }).click()
  const viewer = page.getByRole('dialog', { name: 'Ticket del café' })
  await expect(viewer.getByText('100%')).toBeVisible()
  return viewer
}

const percent = async (viewer: Locator) => parseInt(await viewer.locator('.docview__percent').innerText(), 10)

for (const seat of ['Lead', 'Detective'] as const) {
  test(`${seat}: opens whole, zooms with the buttons and starts over on the next document`, async ({ app, backend, browserName }) => {
    const viewer = await openReceipt(app, backend, seat)
    await expectHealthyLayout(app)
    const stage = (await viewer.locator('.docview__stage').boundingBox())!
    const img = (await viewer.getByAltText('Ticket del café').boundingBox())!
    expect(img.height).toBeLessThanOrEqual(stage.height + 1)
    expect(img.width).toBeLessThanOrEqual(stage.width + 1)

    await viewer.getByRole('button', { name: 'Acercar' }).click()
    await expect(viewer.getByText('150%')).toBeVisible()
    await viewer.getByRole('button', { name: 'Cerrar' }).click()
    await expect(viewer).toBeHidden()
    // Safari never focuses a button that is clicked, so there is nothing to give the focus back to.
    if (browserName !== 'webkit') await expect(app.getByRole('button', { name: /Doc 01/ })).toBeFocused()

    await app.getByRole('button', { name: /Doc 02/ }).click()
    await expect(app.getByRole('dialog', { name: 'Plano de la estación' }).getByText('100%')).toBeVisible()
  })

  test(`${seat}: fingers pinch, drag and double tap the document, never the page`, async ({ app, backend, browserName }, info) => {
    test.skip(!['phone', 'tablet'].includes(info.project.metadata.kind as string), 'touch screens only')
    test.skip(browserName !== 'chromium', 'only Chromium can send a real multi-touch gesture')
    const viewer = await openReceipt(app, backend, seat)
    const box = (await viewer.locator('.docview__stage').boundingBox())!
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const cdp: CDPSession = await app.context().newCDPSession(app)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })

    await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]])
    for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx - 30 - i * 6, cy], [cx + 30 + i * 6, cy]])
    await touch('touchEnd', [])
    expect(await percent(viewer)).toBeGreaterThan(200)
    expect(await app.evaluate(() => window.visualViewport?.scale)).toBe(1)

    const img = viewer.getByAltText('Ticket del café')
    const before = (await img.boundingBox())!
    await touch('touchStart', [[cx, cy]])
    for (let i = 1; i <= 5; i++) await touch('touchMove', [[cx, cy - i * 10]])
    await touch('touchEnd', [])
    await expect.poll(async () => (await img.boundingBox())!.y).toBeLessThan(before.y - 20)

    await app.waitForTimeout(1200) // the glide ends
    await app.touchscreen.tap(cx, cy)
    await app.touchscreen.tap(cx, cy)
    await expect(viewer.getByText('100%')).toBeVisible()
  })
}
