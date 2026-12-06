import { expectContentWidthCap, expectReadableText } from './support/audit'
import { expectNoHorizontalOverflow, expectTapTargets } from './support/checks'
import { expect, test } from './support/fixtures'
import { DISPLAY_CODE } from './support/backend'

// Port of scripts/viewport-check.mjs and scripts/detective-check.mjs: every main screen, dark and light.
for (const scheme of ['dark', 'light'] as const) {
  test.describe(`layout audit (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    test('sign-in', async ({ app }) => {
      await app.goto('/signin')
      await expect(app.getByRole('button', { name: /google/i })).toBeVisible()
      await expectNoHorizontalOverflow(app)
      await expectReadableText(app)
      await expectTapTargets(app)
    })

    test('case list', async ({ leadApp }) => {
      await expect(leadApp.getByRole('heading', { name: 'Tus casos' })).toBeVisible()
      await expectNoHorizontalOverflow(leadApp)
      await expectReadableText(leadApp)
      await expectTapTargets(leadApp)
      await expectContentWidthCap(leadApp, '.lead-page', { tvShare: 0.9 })
    })

    test('desk', async ({ leadApp }) => {
      await leadApp.getByRole('button', { name: /abrir expediente: el último tren/i }).click()
      await expect(leadApp).toHaveURL(/\/lead\/[^/]+$/)
      await expect(leadApp.getByRole('tablist', { name: 'Secciones de la investigación', includeHidden: true })).toBeAttached()
      await expect(leadApp.getByText('Etapa 1 de 3').first()).toBeVisible()
      await expectNoHorizontalOverflow(leadApp)
      await expectReadableText(leadApp)
      await expectTapTargets(leadApp)
      await expectContentWidthCap(leadApp, '.desk__panels', { tvShare: 0.9 })
    })

    test('detective join', async ({ app }) => {
      await app.goto('/join')
      await expect(app.getByLabel('Código de invitación')).toBeVisible()
      await expectNoHorizontalOverflow(app)
      await expectReadableText(app, { paragraphs: true })
      await expectTapTargets(app)
      await expectContentWidthCap(app, '.djoin-d__card', { tvRem: 60, desktopRem: 72 })
    })

    test('display join', async ({ app }) => {
      await app.goto('/display/join')
      await expect(app.getByLabel('Código de la pantalla')).toBeVisible()
      await expectNoHorizontalOverflow(app)
      await expectReadableText(app)
      await expectTapTargets(app)
    })

    test('display wall', async ({ app }) => {
      await app.goto('/display/join')
      await app.getByLabel('Código de la pantalla').fill(DISPLAY_CODE)
      await app.getByRole('button', { name: 'Seguir sin sonido' }).click()
      await expect(app.getByRole('tab', { name: 'Tablero' })).toBeVisible()
      await expectNoHorizontalOverflow(app)
      await expectReadableText(app)
    })
  })
}
