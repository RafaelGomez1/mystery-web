// Multi-viewport screenshots and layout checks against the dev server in preview mode.
// Usage: VITE_PREVIEW_MOCK=true npm run dev  (port 5173), then: node scripts/viewport-check.mjs
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const VIEWPORTS = [
  ['phone-360x800', 360, 800, 'phone'], ['phone-390x844', 390, 844, 'phone'], ['phone-430x932', 430, 932, 'phone'],
  ['tablet-768x1024', 768, 1024, 'tablet'], ['tablet-1024x768', 1024, 768, 'tablet'],
  ['desktop-1280x800', 1280, 800, 'desktop'], ['desktop-1440x900', 1440, 900, 'desktop'],
  ['tv-1920x1080', 1920, 1080, 'tv'], ['tv-3840x2160', 3840, 2160, 'tv'],
]
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const shellDir = readdirSync(cache).find((d) => d.startsWith('chromium_headless_shell'))
const arch = readdirSync(join(cache, shellDir)).find((d) => d.startsWith('chrome-headless-shell'))
const executablePath = join(cache, shellDir, arch, 'chrome-headless-shell')

const browser = await chromium.launch({ executablePath })
const problems = []
const log = (vp, scheme, page, msg) => problems.push(`${vp} [${scheme}] ${page}: ${msg}`)

async function audit(page, vp, kind, scheme, name) {
  const r = await page.evaluate(({ kind }) => {
    const out = { overflow: document.documentElement.scrollWidth > window.innerWidth, small: [], tiny: [], offscreen: [], bodyFont: parseFloat(getComputedStyle(document.body).fontSize) }
    const els = [...document.querySelectorAll('body *')]
    for (const el of els) {
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if (hasText && rect.width > 1 && rect.height > 1) {
        const fs = parseFloat(cs.fontSize)
        if (fs < 12) out.tiny.push(`${el.tagName}.${el.className} ${fs}px`)
        if (rect.right > window.innerWidth + 1 || rect.left < -1) out.offscreen.push(`${el.tagName}.${el.className}`)
        if (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') out.offscreen.push(`clipped ${el.tagName}.${el.className}`)
      }
      if (['phone', 'tablet'].includes(kind) && el.matches('a, button, [role=tab]') && !el.matches('.skip-link')) {
        if (rect.height < 43.5 || rect.width < 43.5) out.small.push(`${el.tagName}.${el.className} ${Math.round(rect.width)}x${Math.round(rect.height)}`)
      }
    }
    const main = document.querySelector('main, .page, .folder, .desk__panels')
    if (main) out.mainWidth = Math.round(main.getBoundingClientRect().width)
    return out
  }, { kind })
  if (r.overflow) log(vp, scheme, name, 'horizontal scroll')
  if (r.bodyFont < 16) log(vp, scheme, name, `body font ${r.bodyFont}px`)
  for (const t of r.tiny) log(vp, scheme, name, `font < 12px: ${t}`)
  for (const t of r.offscreen) log(vp, scheme, name, `off-screen/clipped: ${t}`)
  for (const t of r.small) log(vp, scheme, name, `tap target < 44px: ${t}`)
  return r
}

for (const [vp, w, h, kind] of VIEWPORTS) {
  for (const scheme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 1, hasTouch: kind === 'phone' || kind === 'tablet' })
    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(String(e)))
    const dir = join('docs/screenshots', vp)
    mkdirSync(dir, { recursive: true })

    await page.goto(`${BASE}/signin`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(900)
    await page.screenshot({ path: join(dir, `signin-${scheme}.png`) })
    await audit(page, vp, kind, scheme, 'signin')

    // keyboard focus visible on the Google button
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab')
    const focus = await page.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return { tag: e.tagName, outline: cs.outlineStyle, w: cs.outlineWidth } })
    if (!(focus.outline !== 'none' && parseFloat(focus.w) >= 2)) log(vp, scheme, 'signin', `no visible focus ring (${JSON.stringify(focus)})`)

    await page.getByRole('button', { name: /continuar con google/i }).click()
    await page.waitForSelector('.case-card')
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dir, `cases-${scheme}.png`), fullPage: true })
    const c = await audit(page, vp, kind, scheme, 'cases')
    if (kind === 'tv' && c.mainWidth > w * 0.9) log(vp, scheme, 'cases', `content stretches edge to edge (${c.mainWidth}px of ${w})`)

    await page.getByRole('button', { name: /abrir expediente/i }).first().click()
    await page.waitForSelector('.stage-bar__count')
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dir, `desk-${scheme}.png`) })
    const d = await audit(page, vp, kind, scheme, 'desk')
    if (kind === 'tv' && d.mainWidth > w * 0.9) log(vp, scheme, 'desk', `content stretches edge to edge (${d.mainWidth}px of ${w})`)

    if (w < 1100) {
      await page.getByRole('tab', { name: /tablero/i }).click()
      await page.keyboard.press('ArrowRight')
      const sel = await page.evaluate(() => document.querySelector('[role=tab][aria-selected=true]')?.textContent)
      if (!/Miembros/.test(sel ?? '')) log(vp, scheme, 'desk', `arrow key did not move tab (got ${sel})`)
    }
    for (const e of errors) log(vp, scheme, 'console', e)
    await ctx.close()
  }
}
await browser.close()
console.log(problems.length ? problems.join('\n') : 'NO PROBLEMS')
console.log(`\n${problems.length} problem(s)`)
