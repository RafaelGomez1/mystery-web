import { expect, type Page } from '@playwright/test'
import { viewportKind } from './checks'

/**
 * Text audits ported from scripts/viewport-check.mjs and scripts/detective-check.mjs.
 * Overflow, tap targets and a11y live in checks.ts; this file holds the rest: font sizes, clipped or
 * off-screen text and the content-width caps on big screens.
 */

export type TextAuditOptions = {
  /** Smallest font size (px) allowed on any visible text. Old scripts: 12. */
  minFont?: number
  /** Body font floor (px). viewport-check.mjs: 16. */
  minBodyFont?: number
  /** Also require paragraphs to be at least 15px (detective-check.mjs; its decorative classes are exempt). */
  paragraphs?: boolean
  /** Decorative art (hidden from assistive tech) whose miniature text is texture, not reading matter. */
  skip?: string
}

/** Visible text is never tiny, clipped by its own box, or pushed off the screen. */
export async function expectReadableText(page: Page, opts: TextAuditOptions = {}) {
  const { minFont = 12, minBodyFont = 16, paragraphs = false, skip } = opts
  await page.evaluate(() => document.fonts.ready)
  const problems = await page.evaluate(
    ({ minFont, minBodyFont, paragraphs, skip }) => {
      const out: string[] = []
      const name = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize)
      const body = parseFloat(getComputedStyle(document.body).fontSize)
      if (body < minBodyFont) out.push(`body font ${body}px`)
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden') continue
        if (el.closest('.sr-only') || el.closest('.skip-link') || el.closest('dialog:not([open])')) continue
        if (skip && el.closest(skip)) continue
        const rect = el.getBoundingClientRect()
        if (rect.width <= 1 || rect.height <= 1) continue
        const ownText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '')
        if (!ownText) continue
        const fs = parseFloat(cs.fontSize)
        if (fs < minFont) out.push(`font ${fs}px < ${minFont}px: ${name(el)}`)
        if (paragraphs && el.tagName === 'P' && root >= 16 && fs < 14.9 && !/lamp|dhead|nb__num|dhint__n/.test(el.className)) {
          out.push(`paragraph ${fs}px < 15px: ${name(el)}`)
        }
        if (rect.right > window.innerWidth + 1 || rect.left < -1) out.push(`off-screen: ${name(el)}`)
        if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis') {
          out.push(`clipped: ${name(el)} (${el.scrollWidth} > ${el.clientWidth})`)
        }
      }
      return [...new Set(out)]
    },
    { minFont, minBodyFont, paragraphs, skip },
  )
  expect(problems).toEqual([])
}

/**
 * Big screens: the content column must not stretch edge to edge. `selector` picks the column; on a TV
 * it may take at most `tvShare` of the width (viewport-check.mjs: 0.9). With `maxRem` set it is also
 * capped in rem on TV and desktop (detective-check.mjs: 60rem on TV, 72rem on desktop).
 */
export async function expectContentWidthCap(page: Page, selector: string, opts: { tvShare?: number; tvRem?: number; desktopRem?: number } = {}) {
  const kind = viewportKind()
  if (kind !== 'tv' && kind !== 'desktop') return
  const { width, root, viewport } = await page.evaluate((sel) => {
    const el = document.querySelector(sel)
    return {
      width: el ? Math.round(el.getBoundingClientRect().width) : null,
      root: parseFloat(getComputedStyle(document.documentElement).fontSize),
      viewport: window.innerWidth,
    }
  }, selector)
  expect(width, `no element matches ${selector}`).not.toBeNull()
  if (kind === 'tv') {
    if (opts.tvShare !== undefined) expect(width!).toBeLessThanOrEqual(viewport * opts.tvShare)
    if (opts.tvRem !== undefined) expect(width!).toBeLessThanOrEqual(opts.tvRem * root + 2)
  } else if (opts.desktopRem !== undefined) {
    expect(width!).toBeLessThanOrEqual(opts.desktopRem * 16 + 2)
  }
}
