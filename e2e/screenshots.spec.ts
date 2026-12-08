import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DISPLAY_CODE, INVITE_CODE } from './support/backend'
import { expect, test } from './support/fixtures'
import { openCase, signInAsLead } from './support/lead'
import { joinDetective } from './support/seats'

// Multi-device screenshot pass (`npm run screenshots`). Writes docs/screenshots/<device>-<WxH>/<screen>-<scheme>.png
// for every screen x viewport, then asserts the folder holds exactly that set (no gaps, no
// stale files). Every surface is dark only (noir), so the scheme is always `dark`.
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

const SCHEMES = ['dark'] as const
const SCREENS = [
  'sign-in',
  'case-list',
  'desk',
  'desk-evidence',
  'desk-board',
  'desk-room',
  'desk-accuse',
  'detective-join',
  'detective-welcome',
  'detective-case',
  'detective-characters',
  'display-join',
  'display-wall',
  'display-accusation',
  'display-solved',
] as const
type Screen = (typeof SCREENS)[number]

const dirOf = (v: (typeof VIEWPORTS)[number]) => `${v.device}-${v.width}x${v.height}`
const fileOf = (screen: string, scheme: string) => `${screen}-${scheme}.png`

test.describe.configure({ mode: 'serial' })

for (const scheme of SCHEMES) {
  test.describe(`screenshots (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    for (const vp of VIEWPORTS) {
      const shoot = async (page: import('@playwright/test').Page, screen: Screen) => {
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

        // One test walks the four desk sections (the desk is expensive to reach); each is its own screenshot.
        test('desk', async ({ app: leadApp }) => {
          // A Lead holding every scope, so the shots show live controls rather than the disabled no-scope state.
          await signInAsLead(leadApp)
          await openCase(leadApp)
          await expect(leadApp.getByText(/Etapa 1 de 3/).first()).toBeVisible()
          await shoot(leadApp, 'desk')
          await leadApp.getByRole('tab', { name: 'Evidencias', exact: true }).click()
          await expect(leadApp.getByRole('heading', { name: 'Evidencias', level: 2 })).toBeVisible()
          await shoot(leadApp, 'desk-evidence')
          await leadApp.getByRole('tab', { name: 'Tablero', exact: true }).click()
          await expect(leadApp.getByRole('heading', { name: 'Tablero', level: 2 })).toBeVisible()
          await shoot(leadApp, 'desk-board')
          await leadApp.getByRole('tab', { name: 'Sala', exact: true }).click()
          await expect(leadApp.getByRole('button', { name: 'Abandonar la investigación' })).toBeVisible()
          await shoot(leadApp, 'desk-room')
        })

        // The accusation: the Lead's portraits with one ruled out, then the wall mirroring them and finally the solved case.
        test('desk-accuse', async ({ app: leadApp, backend }) => {
          await signInAsLead(leadApp)
          backend.stage = 2
          backend.solutionRevealed = true
          backend.accusationStartedAt = '2026-12-06T19:00:00Z'
          backend.accused = ['c1']
          backend.attemptsLeft = 2
          await openCase(leadApp)
          await expect(leadApp.getByRole('radio', { name: 'Elvira Montes, inocente' })).toBeVisible()
          await leadApp.getByRole('radio', { name: 'Ramón el revisor' }).check()
          await leadApp.waitForTimeout(500)
          await shoot(leadApp, 'desk-accuse')
        })

        test('display-accusation', async ({ app, backend }) => {
          backend.stage = 2
          backend.accusationStartedAt = '2026-12-06T19:00:00Z'
          backend.accused = ['c2']
          backend.attemptsLeft = 2
          await app.goto('/display/join')
          await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
          await app.getByRole('button', { name: 'Seguir sin sonido' }).click()
          await expect(app.getByRole('listitem', { name: 'Ramón el revisor, inocente' })).toBeVisible()
          await app.waitForTimeout(800)
          await shoot(app, 'display-accusation')
        })

        test('display-solved', async ({ app, backend }) => {
          backend.stage = 2
          backend.solutionRevealed = true
          backend.accusationStartedAt = '2026-12-06T19:00:00Z'
          backend.accused = ['c2']
          backend.attemptsLeft = 2
          await app.goto('/display/join')
          await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
          await app.getByRole('button', { name: 'Seguir sin sonido' }).click()
          await expect(app.getByRole('listitem', { name: 'Ramón el revisor, inocente' })).toBeVisible()
          await expect(app.getByText('En directo')).toBeVisible()
          backend.status = 'FINISHED'
          await backend.emit('accusation.succeeded', { characterId: 'c3' })
          await backend.emit('investigation.ended', {})
          await expect(app.getByRole('listitem', { name: 'Don Aurelio, culpable' })).toBeVisible()
          await app.waitForTimeout(1200)
          await shoot(app, 'display-solved')
        })

        test('detective-join', async ({ app }) => {
          await app.goto('/join')
          await expect(app.getByLabel('Código de invitación')).toBeVisible()
          await shoot(app, 'detective-join')
        })

        test('detective-welcome', async ({ app }) => {
          await app.goto('/join')
          await app.getByLabel('Código de invitación').fill(INVITE_CODE)
          await app.getByRole('button', { name: 'Entrar' }).click()
          await expect(app.getByText('Tu nombre en este caso es')).toBeVisible()
          await shoot(app, 'detective-welcome')
        })

        // One walk through the live phone: the case, then the characters (a tab below 768 px, side by side above).
        test('detective-case', async ({ app }) => {
          await joinDetective(app)
          await app.waitForTimeout(400)
          await shoot(app, 'detective-case')
          const tabs = app.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /Personajes/ })
          if (await tabs.isVisible()) await tabs.click()
          await expect(app.getByRole('heading', { name: 'Personajes' })).toBeVisible()
          await shoot(app, 'detective-characters')
        })

        test('display-join', async ({ app }) => {
          await app.goto('/display/join')
          await expect(app.getByLabel('Código de la pantalla')).toBeVisible()
          await shoot(app, 'display-join')
        })

        test('display-wall', async ({ app, backend }) => {
          // A lived-in desk: notes on three characters and in the notebook.
          backend.notes.push(
            { id: 'n1', text: 'Su billete se validó a las 2:58.', characterId: 'c1' },
            { id: 'n2', text: 'Nadie la vio subir al tren.', characterId: 'c1' },
            { id: 'n3', text: 'No estaba de servicio esa noche.', characterId: 'c2' },
            { id: 'n4', text: 'La llamada se hizo a las 3:12, justo antes de que llegara el tren.' },
          )
          await app.goto('/display/join')
          await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
          await app.getByRole('button', { name: 'Seguir sin sonido' }).click()
          await expect(app.getByRole('tab', { name: 'Tablero' })).toBeVisible()
          await expect(app.getByText('Nadie la vio subir al tren.').first()).toBeVisible()
          await app.waitForTimeout(500) // the desk fades in once
          await shoot(app, 'display-wall')
        })
      })
    }
  })
}

// Runs last (serial mode): the folder must hold exactly the screens x supported schemes x viewports files.
test('screenshot set is complete', () => {
  const expected = VIEWPORTS.flatMap((v) => SCREENS.flatMap((s) => SCHEMES.map((c) => `${dirOf(v)}/${fileOf(s, c)}`))).sort()
  const actual = readdirSync(OUT, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(OUT, d.name)).map((f) => `${d.name}/${f}`))
    .sort()
  expect(actual).toEqual(expected)
})
