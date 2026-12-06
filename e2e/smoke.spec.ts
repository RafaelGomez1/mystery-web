import { expect, test } from '@playwright/test'
import { expectHealthyLayout } from './support/checks'

// Runs against the VITE_PREVIEW_MOCK bundle (project "preview-smoke"): no API faking, the app uses its fixtures.
const INVITE_CODE = 'preview-invite-code-not-a-real-secret'
const DISPLAY_CODE = '04817352'

test('lead: sign in, case list, open a case, desk', async ({ page }) => {
  await page.goto('/signin')
  await expect(page.getByRole('heading', { name: 'Dirige la investigación' })).toBeVisible()
  await expectHealthyLayout(page)

  await page.getByRole('button', { name: 'Continuar con Google' }).click()
  await expect(page).toHaveURL(/\/lead$/)
  await expect(page.getByRole('heading', { name: 'Tus casos' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Abrir expediente: El último tren a Chamartín' })).toBeVisible()
  await expectHealthyLayout(page)

  await page.getByRole('button', { name: 'Abrir expediente: El último tren a Chamartín' }).click()
  await expect(page).toHaveURL(/\/lead\/[^/]+$/)
  await expect(page.getByRole('region', { name: 'Mesa de investigación' })).toBeVisible()
  await expect(page.getByText('Etapa 1 de 3')).toBeVisible()
  await expect(page.getByText('La llamada de madrugada')).toBeVisible()
  await expectHealthyLayout(page)
})

test('detective: join with the invite code and read the case', async ({ page }) => {
  await page.goto('/join')
  await expect(page.getByRole('heading', { name: 'Únete a la investigación' })).toBeVisible()
  await expectHealthyLayout(page)

  await page.getByLabel('Código de invitación').fill(INVITE_CODE)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText('Tu nombre en este caso es')).toBeVisible()
  await expectHealthyLayout(page)

  await page.getByRole('button', { name: 'Abrir el expediente' }).click()
  await expect(page).toHaveURL(/\/detective\/[^/]+$/)
  await expect(page.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
  await expectHealthyLayout(page)
})

test('display: join with the code and see the wall', async ({ page }) => {
  await page.goto('/display/join')
  await expect(page.getByRole('heading', { name: 'Abre la pantalla de la sala' })).toBeVisible()
  await expectHealthyLayout(page)

  await page.getByLabel('Código de la pantalla').fill(DISPLAY_CODE) // eight digits submit by themselves
  await expect(page).toHaveURL(/\/display\/[^/]+$/)
  await page.getByRole('button', { name: 'Seguir sin sonido' }).click()
  await expect(page.getByRole('heading', { name: 'La llamada de madrugada' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Tablero', selected: true })).toBeVisible()
  await expectHealthyLayout(page)
})
