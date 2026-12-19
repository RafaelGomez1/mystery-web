import type { Locator, Page } from '@playwright/test'
import { expectHealthyLayout } from './support/checks'
import { INVESTIGATION_ID } from './support/backend'
import { expect, test } from './support/fixtures'
import { callsTo, dialog, FULL_LEAD, openCase, openDesk, openSection, signInAsLead, skipBriefing, type Section } from './support/lead'

const SECTIONS: Section[] = ['Investigación', 'Pruebas', 'Corcho', 'Patrulla']
const base = `/v1/api/investigations/${INVESTIGATION_ID}`

test.describe('desk layout and tabs', () => {
  test('shows the stage, the connection lamp and the room chip', async ({ app }) => {
    await openDesk(app)
    await expect(app.getByRole('heading', { level: 1, name: 'La llamada de madrugada' })).toBeVisible()
    await expect(app.getByText('¿Desde qué teléfono se hizo la llamada?')).toBeVisible()
    await expect(app.getByText('En directo')).toBeVisible()
    await expect(app.getByRole('button', { name: /^\d+ de servicio$/ })).toBeVisible()
    await expectHealthyLayout(app)
  })

  test('the display code lives in Sala', async ({ app }) => {
    await openDesk(app)
    await openSection(app, 'Patrulla')
    await expect(app.getByText('Código del tablero')).toBeVisible()
    await expect(app.getByText('0 4 8 1 7 3 5 2')).toBeAttached()
  })

  test('tabs switch the visible panel by click on every viewport', async ({ app }) => {
    await openDesk(app)
    const tabs = app.getByRole('tablist', { name: 'Secciones de la investigación' })
    await expect(tabs.getByRole('tab')).toHaveCount(4)
    await expect(tabs.getByRole('tab', { name: 'Investigación', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('tabpanel', { name: 'Investigación' })).toBeVisible()
    await expect(app.getByRole('tabpanel', { name: 'Patrulla' })).toBeHidden()

    for (const name of SECTIONS) {
      await openSection(app, name)
      await expect(app.getByRole('tabpanel', { name })).toBeVisible()
      await expect(app.getByRole('tabpanel')).toHaveCount(1)
      await expectHealthyLayout(app)
    }
  })

  test('the room chip opens Sala', async ({ app }) => {
    await openDesk(app)
    await app.getByRole('button', { name: /^\d+ de servicio$/ }).click()
    await expect(app.getByRole('tab', { name: 'Patrulla', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('tabpanel', { name: 'Patrulla' })).toBeVisible()
  })

  test('arrow keys move between tabs and wrap around', async ({ app }) => {
    await openDesk(app)
    const tab = (name: Section) => app.getByRole('tab', { name, exact: true })
    await tab('Investigación').focus()
    await app.keyboard.press('ArrowRight')
    await expect(tab('Pruebas')).toBeFocused()
    await expect(tab('Pruebas')).toHaveAttribute('aria-selected', 'true')
    await expect(app.getByRole('tabpanel', { name: 'Pruebas' })).toBeVisible()
    await app.keyboard.press('ArrowLeft')
    await expect(tab('Investigación')).toBeFocused()
    await app.keyboard.press('ArrowLeft')
    await expect(tab('Patrulla')).toBeFocused()
    await expect(tab('Patrulla')).toHaveAttribute('aria-selected', 'true')
    await app.keyboard.press('ArrowRight')
    await expect(tab('Investigación')).toBeFocused()
    await expect(tab('Pruebas')).toHaveAttribute('tabindex', '-1')
  })

  test('a lead without scopes sees the controls disabled with the reason', async ({ leadApp }) => {
    // LEAD_USER carries no permissions claim: the UI hints that nothing is allowed.
    await openCase(leadApp)
    await expect(leadApp.getByText('Etapa 1 de 3')).toBeVisible()
    await expect(leadApp.getByRole('button', { name: 'Revelar pista 1' })).toBeDisabled()
    await expect(leadApp.getByRole('button', { name: 'Destapar la solución' })).toBeDisabled()
    await expect(leadApp.getByText('No tienes rango para esto.').first()).toBeVisible()
  })
})

test.describe('briefing', () => {
  test('opens over the live desk on every load, sets the room up and is back from the help icon', async ({ app }) => {
    await signInAsLead(app)
    await openCase(app, undefined, { briefing: true })
    const briefing = dialog(app, 'Instrucciones de servicio')
    await expect(briefing.getByRole('heading', { level: 2, name: 'El caso es tuyo' })).toBeVisible()
    await expectNoScroll(briefing)
    await briefing.getByRole('button', { name: 'Siguiente' }).click()
    await expect(briefing.getByText('0481')).toBeVisible()
    await expectNoScroll(briefing)
    await briefing.getByRole('button', { name: 'Siguiente' }).click()
    await expect(briefing.getByRole('button', { name: /expedir pase/i })).toBeVisible()
    await expectNoScroll(briefing)
    await briefing.getByRole('button', { name: 'Siguiente' }).click()
    await expectNoScroll(briefing)
    await briefing.getByRole('button', { name: 'Siguiente' }).click()
    await expectNoScroll(briefing)
    await briefing.getByRole('button', { name: 'Ir a mi mesa' }).click()
    await expect(briefing).toBeHidden()
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()

    // Nothing in the browser remembers it: a reload brings it back by itself.
    await app.reload()
    await expect(briefing.getByRole('heading', { level: 2, name: 'El caso es tuyo' })).toBeVisible()
    await skipBriefing(app)
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
    await app.getByRole('button', { name: 'Instrucciones de servicio' }).click()
    await expect(briefing.getByRole('button', { name: 'Cerrar la guía' })).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(briefing).toBeHidden()
  })
})

/** Every step must fit its sheet without scrolling, on every viewport (docs/design-brief-lead-briefing.md). */
async function expectNoScroll(briefing: Locator) {
  const body = briefing.locator('.brief__body')
  await expect.poll(() => body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
}

test.describe('invite panel', () => {
  // The QR window is the phone's way; from 760px wide the QR shows in Sala's card (next test).
  const isPhone = (app: Page) => (app.viewportSize()?.width ?? 0) < 760

  test('on a phone, issues a code into a small QR dialog with no countdown, closes and reopens it', async ({ app, backend }) => {
    test.skip(!isPhone(app), 'phones only')
    await openDesk(app)
    await openSection(app, 'Patrulla')
    await expect(app.getByRole('heading', { name: 'Reclutar detectives' })).toBeVisible()
    await app.getByRole('button', { name: 'Expedir pase' }).click()

    const qr = app.getByRole('dialog', { name: 'Únete a la patrulla' })
    await expect(qr).toBeVisible()
    await expect(qr.getByRole('img', { name: /Código QR para unirse/ })).toBeVisible()
    await expect(qr.getByRole('button', { name: 'Copiar enlace' })).toBeVisible()
    await expect(qr.getByText('Válido durante 10 minutos.')).toBeVisible()
    await expect(app.getByRole('timer')).toHaveCount(0)
    await expect(app.getByText(/join#code=/)).toHaveCount(0)
    // Small, never full-screen: the desk stays visible around it.
    const box = await qr.boundingBox()
    const viewport = app.viewportSize()
    expect(box && viewport && box.width < viewport.width).toBe(true)
    const issued = callsTo(backend, 'POST', /\/invite-code$/)
    expect(issued).toHaveLength(1)
    expect(issued[0].auth).toMatch(/^Bearer /)

    await qr.getByRole('button', { name: 'Cerrar' }).click()
    await expect(qr).toBeHidden()
    await expect(app.getByText('Pase en vigor')).toBeVisible()
    await expect(app.getByRole('button', { name: 'Mostrar QR' })).toBeFocused()
    await expectHealthyLayout(app)

    await app.getByRole('button', { name: 'Mostrar QR' }).click()
    await expect(qr).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(qr).toBeHidden()
    expect(callsTo(backend, 'POST', /\/invite-code$/)).toHaveLength(1)
  })

  test('on a laptop or tablet, issues a code into Sala\'s card with no window over the desk', async ({ app, backend }) => {
    test.skip(isPhone(app), 'laptops, tablets and TVs')
    await openDesk(app)
    await openSection(app, 'Patrulla')
    await app.getByRole('button', { name: 'Expedir pase' }).click()

    const card = app.getByRole('region', { name: 'Reclutar detectives' })
    await expect(card.getByRole('img', { name: /Código QR para unirse/ })).toBeVisible()
    // scoped: the closed QR window inside the card has the same line
    await expect(card.locator('.qr-inline').getByText('Válido durante 10 minutos.')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Copiar enlace' })).toBeVisible()
    await expect(app.getByRole('dialog', { name: 'Únete a la patrulla' })).toBeHidden()
    // the card's other lines step aside while the QR shows
    await expect(card.getByRole('button', { name: 'Mostrar QR' })).toBeHidden()
    await expect(app.getByRole('timer')).toHaveCount(0)
    await expect(app.getByText(/join#code=/)).toHaveCount(0)
    expect(callsTo(backend, 'POST', /\/invite-code$/)).toHaveLength(1)
    await expectHealthyLayout(app)
  })

  test('an invite error shows the mapped message', async ({ app, backend }) => {
    await openDesk(app)
    await openSection(app, 'Patrulla')
    backend.failures[`POST ${base}/invite-code`] = { status: 409, code: 'INVESTIGATION_NOT_ACTIVE' }
    await app.getByRole('button', { name: 'Expedir pase' }).click()
    await expect(app.getByRole('alert').filter({ hasText: 'Esa investigación ya no está activa.' })).toBeVisible()
    await expect(app.getByRole('img', { name: /Código QR para unirse/ })).toHaveCount(0)
  })
})

test.describe('stage controls', () => {
  test('reveals hints in order, one next step at a time', async ({ app, backend }) => {
    await openDesk(app)
    await expect(app.getByRole('heading', { level: 2, name: '¿Lo tiene la patrulla?' })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Revelar pista 1' })).toBeEnabled()
    await expect(app.getByRole('button', { name: 'Revelar pista 2' })).toHaveCount(0)
    // Every hint starts sealed; the solution file is stamped "Confidencial".
    await expect(app.getByText('Sin revelar', { exact: true })).toHaveCount(2)
    await expect(app.getByText('Confidencial', { exact: true })).toHaveCount(1)

    await app.getByRole('button', { name: 'Revelar pista 1' }).click()
    await expect(app.getByText('Sin revelar', { exact: true })).toHaveCount(1)
    await expect(app.getByRole('button', { name: 'Revelar pista 1' })).toHaveCount(0)
    await expect(app.getByRole('button', { name: 'Revelar pista 2' })).toBeEnabled()
    expect(callsTo(backend, 'POST', /\/stages\/s1\/hints\/h0-1\/reveal$/)).toHaveLength(1)
    expect(callsTo(backend, 'POST', /\/stages\/s1\/hints\/h0-1\/reveal$/)[0].auth).toMatch(/^Bearer /)

    await app.getByRole('button', { name: 'Revelar pista 2' }).click()
    await expect(app.getByText('Sin revelar', { exact: true })).toHaveCount(0)
    await expect(app.getByRole('button', { name: /Revelar pista/ })).toHaveCount(0)
    await expect(app.getByRole('button', { name: 'Destapar la solución' })).toBeEnabled()
    expect(callsTo(backend, 'POST', /\/stages\/s1\/hints\/h0-2\/reveal$/)).toHaveLength(1)
  })

  test('reveals the solution behind a confirmation, then unlocks the next stage', async ({ app, backend }) => {
    await openDesk(app)
    // The unlock waits, disabled with its reason, until the solution is out.
    const unlock = app.getByRole('button', { name: 'Pasar a la siguiente etapa' })
    await expect(unlock).toBeDisabled()
    await expect(app.getByText('Primero, la solución.')).toBeVisible()

    await app.getByRole('button', { name: 'Destapar la solución' }).click()
    const confirm = dialog(app, '¿Revelar la solución?')
    await expect(confirm).toBeVisible()
    await expect(confirm).toContainText('No hay vuelta atrás')
    expect(callsTo(backend, 'POST', /\/reveal$/)).toHaveLength(0)
    await confirm.getByRole('button', { name: 'Destapar la solución' }).click()

    await expect(app.getByText('Desde la cabina del andén 4.')).toBeVisible()
    expect(callsTo(backend, 'POST', /\/stages\/s1\/reveal$/)).toHaveLength(1)
    await expect(unlock).toBeEnabled()

    await unlock.click()
    await expect(app.getByText('Etapa 2 de 3')).toBeVisible()
    await expect(app.getByRole('heading', { level: 1, name: 'El andén vacío' })).toBeVisible()
    await expect(app.getByText('¿Quién validó el billete de Elvira?')).toBeVisible()
    expect(callsTo(backend, 'POST', /\/stages\/s1\/unlock$/)).toHaveLength(1)
    // New stage: solution sealed again, unlock disabled again.
    await expect(unlock).toBeDisabled()
    await expect(app.getByRole('button', { name: 'Revelar pista 1' })).toBeEnabled()
  })

  test('cancelling the solution confirmation changes nothing', async ({ app, backend }) => {
    await openDesk(app)
    await app.getByRole('button', { name: 'Destapar la solución' }).click()
    const confirm = dialog(app, '¿Revelar la solución?')
    await confirm.getByRole('button', { name: 'Cancelar' }).click()
    await expect(confirm).toBeHidden()
    await expect(app.getByRole('button', { name: 'Destapar la solución' })).toBeEnabled()
    expect(callsTo(backend, 'POST', /\/reveal$/)).toHaveLength(0)
  })

  test('a failed action shows the mapped message', async ({ app, backend }) => {
    await openDesk(app)
    backend.failures[`POST ${base}/stages/s1/hints/h0-1/reveal`] = { status: 409, code: 'STAGE_NOT_CURRENT' }
    await app.getByRole('button', { name: 'Revelar pista 1' }).click()
    const alert = app.getByRole('alert').filter({ hasText: 'La orden no ha llegado' })
    await expect(alert).toContainText('El caso ya avanzó.')
  })

  test('the last stage offers to start the accusation instead of unlocking', async ({ app, backend }) => {
    await signInAsLead(app)
    backend.stage = 2
    backend.solutionRevealed = true
    await openCase(app)
    await expect(app.getByText('Etapa 3 de 3')).toBeVisible()
    await expect(app.getByRole('button', { name: 'Pasar a la siguiente etapa' })).toHaveCount(0)
    await expect(app.getByRole('heading', { name: 'Hora de acusar' })).toBeVisible()
    // Nobody can be picked until the Lead opens the accusation.
    const suspects = app.getByRole('list', { name: 'Sospechosos' })
    await expect(suspects).toHaveCount(0)
    await app.getByRole('button', { name: 'Iniciar acusación' }).click()
    await expect(app.getByRole('heading', { name: '¿Quién fue?' })).toBeAttached()
    await expect(suspects.getByRole('radio')).toHaveCount(3)
  })

  test('the accusation panel is absent before the last stage', async ({ app }) => {
    await openDesk(app)
    await expect(app.getByRole('heading', { level: 2, name: 'Fichas de esta etapa' })).toBeVisible()
    await expect(app.getByRole('heading', { name: '¿Quién fue?' })).toHaveCount(0)
  })

  test('the stage.unlocked event refreshes the stage', async ({ app, backend }) => {
    await openDesk(app)
    await expect(app.getByText('En directo')).toBeVisible()
    backend.stage = 1
    await backend.emit('stage.unlocked', { stage: 's2' })
    await expect(app.getByText('Etapa 2 de 3')).toBeVisible()
    await expect(app.getByRole('heading', { level: 1, name: 'El andén vacío' })).toBeVisible()
  })

  test('the stage.hintRevealed event refreshes the hints', async ({ app, backend }) => {
    await openDesk(app)
    await expect(app.getByText('En directo')).toBeVisible()
    backend.revealedHints = 1
    await backend.emit('stage.hintRevealed', { hint: 'h0-1' })
    await expect(app.getByText('Sin revelar', { exact: true })).toHaveCount(1)
  })

  test('losing the stream shows the lamp as reconnecting, then live again', async ({ app }) => {
    await openDesk(app)
    await expect(app.getByText('En directo')).toBeVisible()
    await app.evaluate(() => (window as unknown as { __sse: { drop: () => void } }).__sse.drop())
    await expect(app.getByText('Reconectando…')).toBeVisible()
    await expect(app.getByText('En directo')).toBeVisible()
  })
})

test.describe('members', () => {
  test('lists the members and removes a detective after confirming', async ({ app, backend }) => {
    backend.members.push({ id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE', name: 'Zorro Veloz', registeredAt: '2026-12-06T18:05:00Z' })
    await openDesk(app)
    await openSection(app, 'Patrulla')
    await expect(app.getByText('2 de servicio, tú incluido', { exact: true })).toBeVisible()
    await expect(app.getByText('Inspector (tú)')).toBeVisible()
    await expect(app.getByText('Zorro Veloz', { exact: true })).toBeVisible()
    await expect(app.getByRole('button', { name: /^Retirar a Inspector/ })).toHaveCount(0)
    await expectHealthyLayout(app)

    await app.getByRole('button', { name: 'Retirar a Zorro Veloz' }).click()
    const confirm = dialog(app, '¿Retirar del caso?')
    await expect(confirm).toContainText('Zorro Veloz sale del caso')
    await confirm.getByRole('button', { name: 'Retirar', exact: true }).click()

    await expect(app.getByText('Zorro Veloz', { exact: true })).toHaveCount(0)
    await expect(app.getByText('1 de servicio, tú incluido', { exact: true })).toBeVisible()
    const removed = callsTo(backend, 'DELETE', /\/members\/m-d1$/)
    expect(removed).toHaveLength(1)
    expect(removed[0].auth).toMatch(/^Bearer /)
  })

  test('cancelling the removal keeps the detective', async ({ app, backend }) => {
    backend.members.push({ id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE', name: 'Zorro Veloz', registeredAt: '2026-12-06T18:05:00Z' })
    await openDesk(app)
    await openSection(app, 'Patrulla')
    await app.getByRole('button', { name: 'Retirar a Zorro Veloz' }).click()
    await dialog(app, '¿Retirar del caso?').getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialog(app, '¿Retirar del caso?')).toBeHidden()
    await expect(app.getByText('Zorro Veloz', { exact: true })).toBeVisible()
    expect(callsTo(backend, 'DELETE', /\/members\//)).toHaveLength(0)
  })

  test('the display seat has its own removal text', async ({ app, backend }) => {
    backend.members.push({ id: 'm-display', investigationId: INVESTIGATION_ID, role: 'DISPLAY', registeredAt: '2026-12-06T18:02:00Z' })
    await openDesk(app)
    await openSection(app, 'Patrulla')
    await expect(app.getByRole('region', { name: 'La patrulla' }).getByText('Tablero', { exact: true })).toBeVisible()
    // The display does not count as a detective.
    await expect(app.getByText('1 de servicio, tú incluido', { exact: true })).toBeVisible()
    await app.getByRole('button', { name: 'Retirar a Tablero' }).click()
    await expect(dialog(app, '¿Retirar del caso?')).toContainText('El tablero se queda a oscuras.')
  })

  test('the member.joined event refreshes the list', async ({ app, backend }) => {
    await openDesk(app)
    await openSection(app, 'Patrulla')
    await expect(app.getByText('1 de servicio, tú incluido', { exact: true })).toBeVisible()
    backend.members.push({ id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE', name: 'Zorro Veloz', registeredAt: '2026-12-06T18:05:00Z' })
    await backend.emit('member.joined', { memberId: 'm-d1' })
    await expect(app.getByText('Zorro Veloz', { exact: true })).toBeVisible()
    await expect(app.getByText('2 de servicio, tú incluido', { exact: true })).toBeVisible()
  })

  test('a removal failure shows the mapped message', async ({ app, backend }) => {
    backend.members.push({ id: 'm-d1', investigationId: INVESTIGATION_ID, role: 'DETECTIVE', name: 'Zorro Veloz', registeredAt: '2026-12-06T18:05:00Z' })
    await openDesk(app)
    await openSection(app, 'Patrulla')
    backend.failures[`DELETE ${base}/members/m-d1`] = { status: 404, code: 'MEMBER_NOT_FOUND' }
    await app.getByRole('button', { name: 'Retirar a Zorro Veloz' }).click()
    await dialog(app, '¿Retirar del caso?').getByRole('button', { name: 'Retirar', exact: true }).click()
    await expect(app.getByRole('alert').filter({ hasText: 'Se resiste a irse. Prueba otra vez.' })).toContainText(
      'Ya no está de servicio.',
    )
  })
})

test.describe('board notes', () => {
  test('adds a general note and a character note', async ({ app, backend }) => {
    await openDesk(app)
    await openSection(app, 'Corcho')
    await expect(app.getByRole('heading', { name: 'Corcho limpio' })).toBeVisible()
    await expect(app.getByText('0 de 50 notas', { exact: true })).toBeVisible()
    await expect(app.getByRole('button', { name: 'Añadir' })).toBeDisabled()
    await expectHealthyLayout(app)

    await app.getByLabel('Nueva nota').fill('La llamada fue a las 3:12')
    await app.getByRole('button', { name: 'Añadir' }).click()
    const general = app.getByRole('region', { name: 'Libreta' })
    await expect(general.getByText('La llamada fue a las 3:12')).toBeVisible()
    await expect(app.getByLabel('Nueva nota')).toHaveValue('')
    await expect(app.getByText('1 de 50 notas', { exact: true })).toBeVisible()

    await app.getByLabel('Nueva nota').fill('Tenía el billete en la mano')
    await app.getByRole('radio', { name: 'Elvira Montes' }).check()
    await app.getByRole('button', { name: 'Añadir' }).click()
    await expect(app.getByRole('region', { name: 'Elvira Montes' }).getByText('Tenía el billete en la mano')).toBeVisible()
    await expect(app.getByText('2 de 50 notas', { exact: true })).toBeVisible()

    const adds = callsTo(backend, 'POST', /\/board\/notes$/)
    expect(adds).toHaveLength(2)
    expect(adds[0].auth).toMatch(/^Bearer /)
    expect(adds[0].body).toMatchObject({ text: 'La llamada fue a las 3:12' })
    expect(adds[1].body).toMatchObject({ text: 'Tenía el billete en la mano', characterId: 'c1' })
  })

  test('edits a note', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'Pista vieja' })
    await openDesk(app)
    await openSection(app, 'Corcho')
    await app.getByRole('button', { name: 'Editar la nota: Pista vieja' }).click()
    await app.getByLabel('Texto de la nota').fill('Pista corregida')
    await app.getByRole('button', { name: 'Guardar' }).click()

    const general = app.getByRole('region', { name: 'Libreta' })
    await expect(general.getByText('Pista corregida')).toBeVisible()
    await expect(app.getByText('Pista vieja')).toHaveCount(0)
    const edits = callsTo(backend, 'PATCH', /\/board\/notes\/n1$/)
    expect(edits).toHaveLength(1)
    expect(edits[0].body).toEqual({ text: 'Pista corregida' })
  })

  test('cancelling an edit keeps the note', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'Pista vieja' })
    await openDesk(app)
    await openSection(app, 'Corcho')
    await app.getByRole('button', { name: 'Editar la nota: Pista vieja' }).click()
    await app.getByLabel('Texto de la nota').fill('Otra cosa')
    await app.getByRole('button', { name: 'Cancelar' }).click()
    await expect(app.getByRole('region', { name: 'Libreta' }).getByText('Pista vieja')).toBeVisible()
    expect(callsTo(backend, 'PATCH', /\/board\/notes\//)).toHaveLength(0)
  })

  test('removes a note after confirming', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'Pista vieja' })
    await openDesk(app)
    await openSection(app, 'Corcho')
    await app.getByRole('button', { name: 'Arrancar la nota: Pista vieja' }).click()
    const confirm = dialog(app, '¿Arrancar la nota?')
    await expect(confirm).toContainText('Pista vieja')
    await confirm.getByRole('button', { name: 'Arrancar nota' }).click()

    await expect(app.getByRole('heading', { name: 'Corcho limpio' })).toBeVisible()
    expect(callsTo(backend, 'DELETE', /\/board\/notes\/n1$/)).toHaveLength(1)
  })

  test('cancelling the removal keeps the note', async ({ app, backend }) => {
    backend.notes.push({ id: 'n1', text: 'Pista vieja' })
    await openDesk(app)
    await openSection(app, 'Corcho')
    await app.getByRole('button', { name: 'Arrancar la nota: Pista vieja' }).click()
    await dialog(app, '¿Arrancar la nota?').getByRole('button', { name: 'Cancelar' }).click()
    await expect(app.getByRole('region', { name: 'Libreta' }).getByText('Pista vieja')).toBeVisible()
    expect(callsTo(backend, 'DELETE', /\/board\/notes\//)).toHaveLength(0)
  })

  test('a full board refuses new notes', async ({ app, backend }) => {
    for (let i = 0; i < 50; i += 1) backend.notes.push({ id: `n${i}`, text: `Nota ${i}` })
    await openDesk(app)
    await openSection(app, 'Corcho')
    await expect(app.getByText('50 de 50 notas', { exact: true })).toBeVisible()
    await expect(app.getByText('Corcho lleno. Arranca una para colgar otra.')).toBeVisible()
    await app.getByLabel('Nueva nota').fill('Una más')
    await expect(app.getByRole('button', { name: 'Añadir' })).toBeDisabled()
  })

  test('the board.noteAdded event refreshes the notes', async ({ app, backend }) => {
    await openDesk(app)
    await openSection(app, 'Corcho')
    await expect(app.getByRole('heading', { name: 'Corcho limpio' })).toBeVisible()
    await expect(app.getByText('En directo')).toBeVisible()
    backend.notes.push({ id: 'n9', text: 'Nota de otro lado' })
    await backend.emit('board.noteAdded', { noteId: 'n9' })
    await expect(app.getByRole('region', { name: 'Libreta' }).getByText('Nota de otro lado')).toBeVisible()
  })
})

test('Evidencias shows numbered document cards in stage strips, each image whole', async ({ app, backend }) => {
  const doc = (id: string, name: string, w: number, h: number) => ({
    id,
    name,
    stageId: 's1',
    stageNumber: 1,
    documentUrl: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#ccc"/></svg>`)}`,
  })
  backend.evidences = [doc('e1', 'Ticket del café', 200, 620), doc('e2', 'Plano de la estación', 960, 540)]
  await openDesk(app)
  await openSection(app, 'Pruebas')
  await expect(app.getByRole('heading', { level: 2, name: 'Pruebas', exact: true })).toBeVisible()
  await expect(app.getByRole('heading', { level: 3, name: /Etapa 01/ })).toBeVisible()
  await expect(app.getByRole('heading', { name: 'Pruebas' })).toHaveCount(1)
  await expect(app.getByRole('button', { name: /Doc 01.*Ticket del café/ })).toBeVisible()
  const map = app.getByRole('button', { name: /Doc 02.*Plano de la estación/ })
  await expect(map).toBeVisible()
  // contain, never cover: the image is never cropped by its frame
  expect(await map.locator('img').evaluate((img) => getComputedStyle(img).objectFit)).toBe('contain')
  await expectHealthyLayout(app)
  await map.click()
  await expect(app.getByRole('dialog', { name: 'Plano de la estación' })).toBeVisible()
})

test.describe('opening scene', () => {
  /** The fake API has no intro: this serves one over it (later routes win), moving NOT_STARTED → STARTED → stage 1. */
  async function serveIntro(page: Page, backend: { state(): object }) {
    let phase: 'NOT_STARTED' | 'STARTED' | 'DONE' = 'NOT_STARTED'
    const posts: string[] = []
    await page.route(
      (url) => url.pathname === base,
      (route) =>
        phase === 'DONE' || route.request().method() !== 'GET'
          ? route.fallback()
          : route.fulfill({ json: { ...backend.state(), currentStage: { kind: 'INTRO', id: 's0', title: 'La escena inicial', phase } } }),
    )
    await page.route(
      (url) => url.pathname === `${base}/intro/start` || url.pathname === `${base}/intro/finish`,
      (route) => {
        const step = new URL(route.request().url()).pathname.split('/').pop() as string
        posts.push(`${step} ${route.request().headers()['authorization'] ?? ''}`)
        phase = step === 'start' ? 'STARTED' : 'DONE'
        return route.fulfill({ status: 204 })
      },
    )
    return posts
  }

  test('starts the scene, then skips it behind a confirmation and lands on stage 1', async ({ app, backend }) => {
    const posts = await serveIntro(app, backend)
    await signInAsLead(app, { ...FULL_LEAD, permissions: [...FULL_LEAD.permissions, 'investigations:start-intro'] })
    await openCase(app)
    await expect(app.getByRole('heading', { level: 1, name: 'La escena inicial' })).toBeVisible()
    await expect(app.getByText('El último tren a Chamartín · Escena inicial')).toBeVisible()
    await expect(app.getByRole('button', { name: 'Saltar la escena inicial' })).toHaveCount(0)
    await expect(app.getByRole('button', { name: /Revelar pista/ })).toHaveCount(0)

    await app.getByRole('button', { name: 'Empezar la investigación' }).click()
    await expect(app.getByRole('heading', { name: 'Rodando en el tablero' })).toBeVisible()
    expect(posts).toEqual([expect.stringMatching(/^start Bearer /)])

    await app.getByRole('button', { name: 'Saltar la escena inicial' }).click()
    const confirm = dialog(app, '¿Saltar la escena inicial?')
    await confirm.getByRole('button', { name: 'Cancelar' }).click()
    await expect(confirm).toBeHidden()
    expect(posts).toHaveLength(1)

    await app.getByRole('button', { name: 'Saltar la escena inicial' }).click()
    await confirm.getByRole('button', { name: 'Saltar la escena' }).click()
    await expect(app.getByText('Etapa 1 de 3')).toBeVisible()
    expect(posts).toHaveLength(2)
    expect(posts[1]).toMatch(/^finish /)
  })
})
