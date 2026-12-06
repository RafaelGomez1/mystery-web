import { expect, type Locator, type Page } from '@playwright/test'
import { fakeAuth0, LEAD_USER, type TestUser } from './auth'
import { INVESTIGATION_ID, type FakeBackend } from './backend'
import { viewportKind } from './checks'

export const CASE_TITLE = 'El último tren a Chamartín'

/** Every scope the Lead UI checks with `can(...)`. The shared LEAD_USER has none, so its buttons are disabled. */
export const LEAD_SCOPES = [
  'investigations:reveal-hint',
  'investigations:reveal-solution',
  'investigations:unlock-next-stage',
  'investigations:solve',
  'investigations:abandon',
  'members:remove',
  'board:add-note',
  'board:edit-note',
  'board:remove-note',
]
export const FULL_LEAD: TestUser = { ...LEAD_USER, permissions: LEAD_SCOPES }

/** Signs in through the fake Auth0 round trip as a Lead holding every scope (later routes win over the fixture's). */
export async function signInAsLead(page: Page, user: TestUser = FULL_LEAD) {
  await fakeAuth0(page, user)
  await page.goto('/signin')
  await page.getByRole('button', { name: 'Continuar con Google' }).click()
  await page.waitForURL('**/lead')
  await expect(page.getByRole('heading', { level: 1, name: 'Tus casos' })).toBeVisible()
}

/** From the case list: opens the case and waits for the desk of the fake investigation. */
export async function openCase(page: Page, title = CASE_TITLE) {
  await page.getByRole('button', { name: `Abrir expediente: ${title}` }).click()
  await page.waitForURL(`**/lead/${INVESTIGATION_ID}`)
}

/** Signs in, opens the first case and waits for the stage bar. `stageLabel` is the expected "Etapa n de 3". */
export async function openDesk(page: Page, stageLabel = 'Etapa 1 de 3') {
  await signInAsLead(page)
  await openCase(page)
  await expect(page.getByText(stageLabel, { exact: true })).toBeVisible()
}

/** Desktop and TV (>= 1100px) show every panel at once and hide the tab bar; phone and tablet show one panel. */
export const hasTabs = () => !['desktop', 'tv'].includes(viewportKind())

export type Section = 'Acciones' | 'Caso' | 'Tablero' | 'Miembros' | 'Teléfono'

/** Makes a desk section usable on any viewport. */
export async function openSection(page: Page, name: Section) {
  if (hasTabs()) await page.getByRole('tab', { name, exact: true }).click()
}

/** The open confirmation dialog with this title. Scope clicks here: its confirm label often equals a page button's. */
export function dialog(page: Page, title: string): Locator {
  return page.getByRole('dialog', { name: title })
}

/**
 * The fake answers 404 for a canceled investigation, but the real API answers CANCELED (or 401).
 * Serves the CANCELED state so the desk shows its end screen.
 */
export async function serveCanceledState(page: Page, backend: FakeBackend) {
  await page.route(`**/v1/api/investigations/${INVESTIGATION_ID}`, async (route) => {
    if (route.request().method() === 'GET' && backend.status === 'CANCELED') {
      await route.fulfill({ json: { ...backend.state(), status: 'CANCELED' } })
      return
    }
    await route.fallback()
  })
}

export const callsTo = (backend: FakeBackend, method: string, pathPattern: RegExp) =>
  backend.calls.filter((c) => c.method === method && pathPattern.test(c.path))
