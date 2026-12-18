import { expectContentWidthCap, expectReadableText } from './support/audit'
import { expectNoHorizontalOverflow, expectTapTargets } from './support/checks'
import { expect, test } from './support/fixtures'
import { typeDisplayCode } from './support/seats'

// Port of scripts/viewport-check.mjs and scripts/detective-check.mjs: every main screen (noir, dark only).
for (const scheme of ['dark'] as const) {
  test.describe(`layout audit (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    test('sign-in', async ({ app }) => {
      await app.goto('/signin')
      await expect(app.getByRole('button', { name: /google/i })).toBeVisible()
      await expectNoHorizontalOverflow(app)
      // The fingerprint record card is aria-hidden desk art: its field labels are texture, not reading matter.
      await expectReadableText(app, { skip: '.printcard' })
      await expectTapTargets(app)
    })

    test('case list', async ({ leadApp }) => {
      await expect(leadApp.getByRole('heading', { name: 'Mis casos' })).toBeVisible()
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
      await expectContentWidthCap(leadApp, '.desk__main', { tvShare: 0.9 })
    })

    test('detective join', async ({ app }) => {
      // A link without a code: the join's only screen of its own (a code goes straight to the teletype).
      await app.goto('/join')
      await expect(app.getByRole('heading', { name: 'Pase incompleto' })).toBeVisible()
      await expectNoHorizontalOverflow(app)
      await expectReadableText(app, { paragraphs: true })
      await expectTapTargets(app)
      await expectContentWidthCap(app, '.djoin-d__card', { tvRem: 60, desktopRem: 72 })
    })

    test('display join', async ({ app }) => {
      await app.goto('/display/join')
      await expect(app.getByLabel('Código del tablero')).toBeVisible()
      await expectNoHorizontalOverflow(app)
      await expectReadableText(app)
      await expectTapTargets(app)
    })

    test('display wall', async ({ app }) => {
      await app.goto('/display/join')
      await typeDisplayCode(app)
      await app.getByRole('button', { name: 'Seguir sin sonido' }).click()
      await expect(app.getByRole('tab', { name: 'Corcho' })).toBeVisible()
      await expectNoHorizontalOverflow(app)
      await expectReadableText(app)
    })
  })
}
