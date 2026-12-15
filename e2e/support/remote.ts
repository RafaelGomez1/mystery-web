import type { Page } from '@playwright/test'

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const

/**
 * What a TV remote cannot do on the current screen (docs/tv-remote.md, R1 and R2): starting from the focused element,
 * presses every arrow on every control it can get to. `unreachable` are controls no arrow path leads to; `trapped`
 * are controls with no arrow path back to the start. With a dialog or a full-screen moment up, only its controls count.
 * View tabs are left out as targets, and Left/Right are not pressed on them: they switch view (tested on its own).
 */
export async function remoteGaps(page: Page) {
  const scan = () =>
    page.evaluate(() => {
      const win = window as unknown as { __remoteSeq?: number }
      // The same screens the app keeps the arrows in (SCOPES in src/display/remote.ts): the topmost one counts.
      const root = [...document.querySelectorAll('dialog[open], [aria-modal="true"], [data-remote-scope]')].at(-1) ?? document.body
      const controls = [...root.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex]')].filter(
        (el) =>
          !el.matches(':disabled, [tabindex="-1"], [role="tab"], .skip-link') &&
          !el.closest('[inert]') &&
          // The docked phone's own buttons lie below the screen edge; its `3` circle is the way in.
          !(el.closest('.display__dock .phone:not(.is-raised) .ph-frame') && !el.closest('.ph-frame')?.contains(document.activeElement)) &&
          el.getClientRects().length > 0 &&
          getComputedStyle(el).visibility !== 'hidden' &&
          // A focusable scroll box around real controls is not a control of its own.
          !(el.hasAttribute('tabindex') && el.querySelector('button, a[href]')),
      )
      const idOf = (el: HTMLElement) => (el.dataset.remoteId ??= String((win.__remoteSeq = (win.__remoteSeq ?? 0) + 1)))
      const active = document.activeElement as HTMLElement | null
      return {
        active: active && active !== document.body ? idOf(active) : null,
        activeIsTab: active?.getAttribute('role') === 'tab',
        targets: controls.map((el) => ({ id: idOf(el), label: (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().slice(0, 40) })),
      }
    })

  const focus = (id: string) =>
    page.evaluate((key) => {
      const el = document.querySelector<HTMLElement>(`[data-remote-id="${key}"]`)
      el?.focus({ preventScroll: true })
      return el !== null && document.activeElement === el
    }, id)

  const first = await scan()
  if (!first.active) throw new Error('Nothing is focused: a remote has nowhere to start from (R5).')
  const start = first.active
  const labels = new Map(first.targets.map((t) => [t.id, t.label]))
  const edges = new Map<string, Set<string>>()
  const queue = [start]

  for (let i = 0; i < queue.length; i++) {
    const from = queue[i]
    const next = new Set<string>()
    edges.set(from, next)
    for (const key of ARROWS) {
      if (!(await focus(from))) break
      if ((await scan()).activeIsTab && (key === 'ArrowLeft' || key === 'ArrowRight')) continue
      await page.keyboard.press(key)
      const after = await scan()
      for (const t of after.targets) labels.set(t.id, t.label)
      if (!after.active) continue
      next.add(after.active)
      if (!queue.includes(after.active)) queue.push(after.active)
    }
  }

  // Walk the moves backwards from the start: whatever is left out can be entered but not left.
  const back = new Set([start])
  for (let grew = true; grew; ) {
    grew = false
    for (const [from, next] of edges) {
      if (!back.has(from) && [...next].some((to) => back.has(to))) {
        back.add(from)
        grew = true
      }
    }
  }

  const reached = new Set(queue)
  const name = (id: string) => labels.get(id) ?? id
  return {
    unreachable: [...labels.keys()].filter((id) => !reached.has(id)).map(name),
    trapped: queue.filter((id) => !back.has(id)).map(name),
  }
}
