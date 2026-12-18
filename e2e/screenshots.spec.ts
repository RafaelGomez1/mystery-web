import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { INVESTIGATION_ID, INVITE_CODE } from './support/backend'
import { expect, test } from './support/fixtures'
import { openCase, signInAsLead } from './support/lead'
import { dropStream, joinDetective, joinDisplay } from './support/seats'

// Synthetic evidence images (no real case data): a tall receipt, a wide map and a square photo.
const svg = (w: number, h: number, fill: string, body = '') =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${fill}"/>${body}</svg>`)}`
const rows = (n: number, w: number) => Array.from({ length: n }, (_, i) => `<rect x="20" y="${60 + i * 18}" width="${w - (i % 3) * 30}" height="5" fill="#555"/>`).join('')
const SAMPLE_EVIDENCES = [
  { id: 'e1', name: 'Ticket del café', stageId: 's1', stageNumber: 1, documentUrl: svg(200, 620, '#efece4', rows(28, 160)) },
  { id: 'e2', name: 'Plano de la estación', stageId: 's1', stageNumber: 1, documentUrl: svg(960, 540, '#dfe3d6', '<path d="M0 300 C200 260 400 340 960 280" stroke="#6b7f9a" stroke-width="28" fill="none"/>') },
  { id: 'e3', name: 'Cartera de Elvira', stageId: 's1', stageNumber: 1, documentUrl: svg(600, 600, '#59544c', '<rect x="120" y="140" width="360" height="300" rx="10" fill="#7d6a52"/>') },
]
const SAMPLE_MEMBERS = [
  { id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE' as const, name: 'Marcos', registeredAt: '2026-12-06T18:04:00Z' },
  { id: 'm-d2', investigationId: INVESTIGATION_ID, role: 'DETECTIVE' as const, name: 'Inés', registeredAt: '2026-12-06T18:05:00Z' },
  { id: 'm-d3', investigationId: INVESTIGATION_ID, role: 'DETECTIVE' as const, name: 'Rodrigo', registeredAt: '2026-12-06T18:11:00Z' },
  { id: 'm-disp', investigationId: INVESTIGATION_ID, role: 'DISPLAY' as const, registeredAt: '2026-12-06T18:02:00Z' },
]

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
  'catalogue',
  'catalogue-case',
  'desk',
  'desk-evidence',
  'desk-board',
  'desk-room',
  'desk-accuse',
  'desk-archived',
  'desk-gone',
  'detective-join',
  'detective-welcome',
  'detective-case',
  'detective-characters',
  'display-join',
  'display-wall',
  'display-accusation',
  'display-solved',
  'display-closed',
  'display-replaced',
] as const
type Screen = (typeof SCREENS)[number]

const dirOf = (v: (typeof VIEWPORTS)[number]) => `${v.device}-${v.width}x${v.height}`
const fileOf = (screen: string, scheme: string) => `${screen}-${scheme}.png`

test.describe.configure({ mode: 'serial' })

/**
 * Joins the Display and waits until the teletype arrival is gone. It covers a wall that is already in the DOM, so a
 * visible card or tab does not mean it can be seen. Reduced motion shortens the moments; the resting screen is the same.
 */
async function openWall(page: import('@playwright/test').Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await joinDisplay(page)
  await expect(page.locator('.teletype')).toHaveCount(0, { timeout: 15_000 })
}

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
          // Let the card's arrival (ghost print, reading head, button) finish so the capture is the resting page.
          await app.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
          await shoot(app, 'sign-in')
        })

        test('case-list', async ({ leadApp }) => {
          await expect(leadApp.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
          await shoot(leadApp, 'case-list')
        })

        test('catalogue', async ({ leadApp }) => {
          await leadApp.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Catálogo' }).click()
          await expect(leadApp.getByRole('heading', { level: 1, name: 'Catálogo' })).toBeVisible()
          await shoot(leadApp, 'catalogue')
          await leadApp.getByRole('link', { name: 'Niebla en el puerto' }).click()
          await expect(leadApp.getByRole('heading', { level: 1, name: 'Niebla en el puerto' })).toBeVisible()
          await shoot(leadApp, 'catalogue-case')
        })

        // One test walks the four desk sections (the desk is expensive to reach); each is its own screenshot.
        test('desk', async ({ app: leadApp, backend }) => {
          // Documents of very different shapes (the 3:4 frame must show each whole) and a full table in Sala.
          backend.evidences = SAMPLE_EVIDENCES
          backend.members.push(...SAMPLE_MEMBERS)
          // A Lead holding every scope, so the shots show live controls rather than the disabled no-scope state.
          await signInAsLead(leadApp)
          await openCase(leadApp)
          await expect(leadApp.getByText(/Etapa 1 de 3/).first()).toBeVisible()
          await shoot(leadApp, 'desk')
          await leadApp.getByRole('tab', { name: 'Pruebas', exact: true }).click()
          await expect(leadApp.getByRole('heading', { name: 'Pruebas', level: 2 })).toBeVisible()
          await shoot(leadApp, 'desk-evidence')
          await leadApp.getByRole('tab', { name: 'Corcho', exact: true }).click()
          await expect(leadApp.getByRole('heading', { name: 'Corcho', level: 2 })).toBeVisible()
          await shoot(leadApp, 'desk-board')
          await leadApp.getByRole('tab', { name: 'Patrulla', exact: true }).click()
          await expect(leadApp.getByRole('button', { name: 'Archivar' })).toBeVisible()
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
          await openWall(app)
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
          await openWall(app)
          await expect(app.getByRole('listitem', { name: 'Ramón el revisor, inocente' })).toBeVisible()
          await expect(app.getByText('En directo')).toBeVisible()
          backend.status = 'FINISHED'
          await backend.emit('accusation.succeeded', { characterId: 'c3' })
          await backend.emit('investigation.ended', {})
          // The end board is built behind the finale's title card: wait for the card to go and the report to be told.
          await expect(app.getByRole('heading', { name: 'Sentencia' })).toBeVisible({ timeout: 15_000 })
          await expect(app.locator('.finale-title')).toHaveCount(0)
          await expect(app.locator('.report__body:not([aria-hidden]) > p')).toHaveText(['Fue Elvira.'])
          await app.waitForTimeout(1200)
          await shoot(app, 'display-solved')
        })

        // The screens of a client with no case left: the board's used ticket, on the Display and on the Lead.
        test('display-closed', async ({ app, backend }) => {
          await joinDisplay(app)
          backend.status = 'CANCELED'
          await backend.emit('investigation.canceled', {})
          await expect(app.getByRole('heading', { name: 'Caso cerrado' })).toBeVisible()
          await app.waitForTimeout(800)
          await shoot(app, 'display-closed')
        })

        test('display-replaced', async ({ app, backend }) => {
          await joinDisplay(app)
          backend.status = 'CANCELED'
          await dropStream(app)
          await expect(app.getByRole('heading', { name: 'Tablero relevado del servicio' })).toBeVisible()
          await app.waitForTimeout(800)
          await shoot(app, 'display-replaced')
        })

        test('desk-archived and desk-gone', async ({ app: leadApp, backend }) => {
          await signInAsLead(leadApp)
          await openCase(leadApp)
          await expect(leadApp.getByText('En directo')).toBeVisible()
          backend.status = 'CANCELED'
          await backend.emit('investigation.canceled', {})
          await expect(leadApp.getByRole('heading', { name: 'Archivado' })).toBeVisible()
          await leadApp.waitForTimeout(800)
          // The stamp carries today's date: pinned, or the committed image would change every day.
          await leadApp.locator('.closed-stamp').evaluate((stamp) => (stamp.textContent = '15 dic 2026'))
          await shoot(leadApp, 'desk-archived')
          // No seat for this one in the browser: the reason is unknown.
          await leadApp.goto('/lead/00000000-0000-4000-8000-000000000000')
          await expect(leadApp.getByRole('heading', { name: 'Caso fuera de tu jurisdicción' })).toBeVisible()
          await leadApp.waitForTimeout(800)
          await shoot(leadApp, 'desk-gone')
        })

        test('detective-join', async ({ app }) => {
          // A link without a code: the only join screen with something to read (a code goes straight to the teletype).
          await app.goto('/join')
          await expect(app.getByRole('heading', { name: 'Pase incompleto' })).toBeVisible()
          await shoot(app, 'detective-join')
        })

        test('detective-welcome', async ({ app }) => {
          await app.goto(`/join#code=${encodeURIComponent(INVITE_CODE)}`)
          await expect(app.getByText('Tu nombre en clave:', { exact: true })).toBeVisible()
          // Let Central's teletype print the order and fly the codename in, so the capture is the resting welcome.
          await expect(app.locator('.teletype')).toHaveCount(0, { timeout: 10_000 })
          await shoot(app, 'detective-welcome')
        })

        // One walk through the live phone: the case, then the suspects (a tab on every size).
        test('detective-case', async ({ app }) => {
          await joinDetective(app)
          await app.waitForTimeout(400)
          await shoot(app, 'detective-case')
          await app.getByRole('tablist', { name: 'Secciones' }).getByRole('tab', { name: /Sospechosos/ }).click()
          await expect(app.getByRole('heading', { name: 'Sospechosos' })).toBeVisible()
          await shoot(app, 'detective-characters')
        })

        test('display-join', async ({ app }) => {
          await app.goto('/display/join')
          await expect(app.getByLabel('Código del tablero')).toBeVisible()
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
          await openWall(app)
          await expect(app.getByRole('tab', { name: 'Corcho' })).toBeVisible()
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
