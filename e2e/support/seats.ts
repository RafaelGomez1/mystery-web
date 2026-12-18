import type { Page } from '@playwright/test'
import { DISPLAY_CODE, INVESTIGATION_ID, INVITE_CODE } from './backend'
import { expect } from './fixtures'

type SseDriver = { drop: () => void; urls: () => string[] }
/** Simulates the browser giving up on the event stream (EventSource readyState CLOSED + `onerror`). */
export const dropStream = (page: Page) => page.evaluate(() => (window as unknown as { __sse: SseDriver }).__sse.drop())
/** URLs every EventSource of this page was opened with, oldest first. */
export const streamUrls = (page: Page) => page.evaluate(() => (window as unknown as { __sse: SseDriver }).__sse.urls())

/** Number of times the page has read the investigation state (GET /investigations/:id). */
export const stateReads = (backend: { calls: { method: string; path: string }[] }) =>
  backend.calls.filter((c) => c.method === 'GET' && c.path === `/v1/api/investigations/${INVESTIGATION_ID}`).length

/** Detective journey up to the live case view: join with the invite code, open the notebook, wait for the stream. */
/** The Lead's invite link (the QR holds the same): detectives never type a code. */
export const inviteLink = (code = INVITE_CODE) => `/join#code=${encodeURIComponent(code)}`

export async function joinDetective(page: Page) {
  await page.goto(inviteLink())
  await page.getByRole('button', { name: 'Abrir el expediente' }).click()
  await page.waitForURL(`**/detective/${INVESTIGATION_ID}`)
  await expect(page.getByText('En directo')).toBeVisible()
}

/** The digits on the Display's ticket. It has no text field: it only shows them. */
export const ticketDigits = (page: Page) => page.locator('.djoin__slots')

/** Types a code on the Display's join, which takes the number keys from any focus. Eight digits submit by themselves. */
export async function typeDisplayCode(page: Page, code = DISPLAY_CODE) {
  await expect(page.getByRole('group', { name: 'Teclado numérico' }).locator(':focus')).toBeVisible()
  await page.keyboard.type(code)
}

/**
 * Display journey up to the live wall. `sound`: 'skip' answers "Seguir sin sonido", 'on' answers
 * "Activar el sonido", 'keep' leaves the gate up. Any answer is controller input, which holds takeovers
 * back for 4 s (INPUT_GRACE_MS): specs that wait for a takeover use `TAKEOVER_TIMEOUT`. An answered gate also plays
 * the teletype arrival, which drops all input until it ends, so this waits for it.
 */
export async function joinDisplay(page: Page, sound: 'skip' | 'on' | 'keep' = 'skip') {
  await page.goto('/display/join')
  await typeDisplayCode(page)
  await page.waitForURL(`**/display/${INVESTIGATION_ID}`)
  const gate = page.getByRole('dialog', { name: '¿Con sonido?' })
  await expect(gate).toBeVisible()
  // Events pushed before the stream is open are lost by the fake: wait for the lamp. A case already finished has
  // none, and nothing to wait for: its way out says the wall is there.
  await expect(page.getByText('En directo').or(page.getByRole('button', { name: 'Volver al inicio' }))).toBeVisible()
  if (sound === 'keep') return
  await page.getByRole('button', { name: sound === 'on' ? 'Activar el sonido' : 'Seguir sin sonido' }).click()
  await expect(gate).toBeHidden()
  await expect(page.locator('.teletype')).toHaveCount(0, { timeout: 15_000 })
}

/** 4 s input grace + the takeover itself: generous so a queued takeover is always seen. */
export const TAKEOVER_TIMEOUT = 20_000

/** Queries without `retry: false` retry 3 times (1 s, 2 s, 4 s) before an error is shown. */
export const QUERY_RETRY_TIMEOUT = 15_000
