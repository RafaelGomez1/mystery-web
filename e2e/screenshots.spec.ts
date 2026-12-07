import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DISPLAY_CODE } from './support/backend'
import { expect, test } from './support/fixtures'

// Multi-device screenshot pass (`npm run screenshots`). Writes docs/screenshots/<device>-<WxH>/<screen>-<scheme>.png
// for every screen x viewport x colour scheme, then asserts the folder holds exactly that set (no gaps, no stale files).
// TV shots are viewport-sized (a 4K full-page PNG is huge); everything else is full page.

const OUT = join(process.cwd(), 'docs', 'screenshots')

const VIEWPORTS = [
  { device: 'phone', width: 360, height: 800 },
  { device: 'phone', width: 390, height: 844 },
  { device: 'phone', width: 430, height: 932 },
  { device: 'tablet', width: 768, height: 1024 },
  { device: 'tablet', width: 1024, height: 768 },
  { device: 'desktop', width: 1280, height: 800 },
  { device: 'desktop', width: 1440, height: 900 },
  { device: 'tv', width: 1920, height: 1080 },
  { device: 'tv', width: 3840, height: 2160 },
] as const

const SCHEMES = ['dark', 'light'] as const
const SCREENS = ['sign-in', 'case-list', 'desk', 'detective-join', 'display-join', 'display-wall'] as const

const dirOf = (v: (typeof VIEWPORTS)[number]) => `${v.device}-${v.width}x${v.height}`
const fileOf = (screen: string, scheme: string) => `${screen}-${scheme}.png`

test.describe.configure({ mode: 'serial' })

for (const scheme of SCHEMES) {
  test.describe(`screenshots (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    for (const vp of VIEWPORTS) {
      const shoot = async (page: import('@playwright/test').Page, screen: (typeof SCREENS)[number]) => {
        await page.evaluate(() => document.fonts.ready)
        mkdirSync(join(OUT, dirOf(vp)), { recursive: true })
        await page.screenshot({ path: join(OUT, dirOf(vp), fileOf(screen, scheme)), fullPage: vp.device !== 'tv' })
      }

      test.describe(dirOf(vp), () => {
        test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.device === 'phone' || vp.device === 'tablet' })

        test('sign-in', async ({ app }) => {
          await app.goto('/signin')
          await expect(app.getByRole('button', { name: /google/i })).toBeVisible()
          await shoot(app, 'sign-in')
        })

        test('case-list', async ({ leadApp }) => {
          await expect(leadApp.getByRole('heading', { name: 'Tus casos' })).toBeVisible()
          await shoot(leadApp, 'case-list')
        })

        test('desk', async ({ leadApp }) => {
          await leadApp.getByRole('button', { name: /abrir expediente: el último tren/i }).click()
          await expect(leadApp).toHaveURL(/\/lead\/[^/]+$/)
          await expect(leadApp.getByText('Etapa 1 de 3').first()).toBeVisible()
          await shoot(leadApp, 'desk')
        })

        test('detective-join', async ({ app }) => {
          await app.goto('/join')
          await expect(app.getByLabel('Código de invitación')).toBeVisible()
          await shoot(app, 'detective-join')
        })

        test('display-join', async ({ app }) => {
          await app.goto('/display/join')
          await expect(app.getByLabel('Código de la pantalla')).toBeVisible()
          await shoot(app, 'display-join')
        })

        test('display-wall', async ({ app }) => {
          await app.goto('/display/join')
          await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
          await app.getByRole('button', { name: 'Seguir sin sonido' }).click()
          await expect(app.getByRole('tab', { name: 'Tablero' })).toBeVisible()
          await shoot(app, 'display-wall')
        })
      })
    }
  })
}

// Runs last (serial mode): the folder must hold exactly screens x schemes x viewports files.
test('screenshot set is complete', () => {
  const expected = VIEWPORTS.flatMap((v) => SCREENS.flatMap((s) => SCHEMES.map((c) => `${dirOf(v)}/${fileOf(s, c)}`))).sort()
  const actual = readdirSync(OUT, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(OUT, d.name)).map((f) => `${d.name}/${f}`))
    .sort()
  expect(actual).toEqual(expected)
})
