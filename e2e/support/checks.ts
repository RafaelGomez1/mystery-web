import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Viewport class of the running Playwright project: phone | tablet | desktop | tv. */
export const viewportKind = () => (test.info().project.metadata as { kind?: string }).kind ?? 'desktop'

/** No WCAG A/AA violations (axe). Pass `exclude` selectors for third-party or decorative regions only. */
export async function expectAccessible(page: Page, exclude: string[] = []) {
  // Entrance animations fade in from opacity 0: axe would measure contrast mid-fade. Reduced motion shows the settled state.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Transitions already under way keep running: let the finite ones finish (capped), so contrast is read at rest.
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime))).map((a) => a.finished.catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]),
  )
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
  for (const selector of exclude) builder = builder.exclude(selector)
  const { violations } = await builder.analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

/** The page never scrolls sideways. */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

/** Touch viewports (phone, tablet): every visible button, link and input is at least 44x44 CSS px. */
export async function expectTapTargets(page: Page) {
  if (!['phone', 'tablet'].includes(viewportKind())) return
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [role="button"]')]
      .filter((el) => {
        const b = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('.sr-only') && !el.closest('dialog:not([open])')
      })
      .filter((el) => {
        const b = el.getBoundingClientRect()
        return b.width < 43.5 || b.height < 43.5
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`),
  )
  expect(small).toEqual([])
}

/** The standard pass for a screen that has finished loading: a11y, no sideways scroll, tap targets. */
export async function expectHealthyLayout(page: Page, opts: { exclude?: string[] } = {}) {
  await expectAccessible(page, opts.exclude)
  await expectNoHorizontalOverflow(page)
  await expectTapTargets(page)
}
