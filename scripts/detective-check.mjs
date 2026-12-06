// Screenshots and layout checks of the Detective UI in preview mode, over the device matrix.
// Run with: python3 .claude/skills/webapp-testing/scripts/with_server.py --server "VITE_PREVIEW_MOCK=true npm run dev -- --port 5190 --bypass-lock" --port 5190 -- node scripts/detective-check.mjs
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE ?? 'http://localhost:5190'
const CODE = 'preview-invite-code-not-a-real-secret'
const MATRIX = [
  ['phone-360x800', 360, 800, 'phone'], ['phone-390x844', 390, 844, 'phone'], ['phone-430x932', 430, 932, 'phone'],
  ['tablet-768x1024', 768, 1024, 'tablet'], ['tablet-1024x768', 1024, 768, 'tablet'],
  ['desktop-1280x800', 1280, 800, 'desktop'], ['desktop-1440x900', 1440, 900, 'desktop'],
  ['tv-1920x1080', 1920, 1080, 'tv'], ['tv-3840x2160', 3840, 2160, 'tv'],
  ['phone-390x844-light', 390, 844, 'phone', 'light'], ['desktop-1280x800-light', 1280, 800, 'desktop', 'light'],
]
const problems = []
const note = (vp, page, msg) => problems.push(`${vp} / ${page}: ${msg}`)

async function checks(page, vp, kind, name) {
  const r = await page.evaluate((kind) => {
    const out = { overflowX: document.documentElement.scrollWidth > window.innerWidth, small: [], clipped: [], tap: [], body: null }
    const vis = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
    for (const el of document.querySelectorAll('body *')) {
      if (!vis(el) || el.closest('.sr-only')) continue
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      const s = getComputedStyle(el)
      if (own && el.closest('dialog:not([open])') === null) {
        const fs = parseFloat(s.fontSize)
        const root = parseFloat(getComputedStyle(document.documentElement).fontSize)
        if (fs < 12) out.small.push(`${el.className || el.tagName} ${fs}px`)
        if (el.tagName === 'P' && fs < 16 && root >= 16 && !/lamp|dhead|page__num|dhint__n/.test(el.className) && fs < 14.9) out.small.push(`p ${el.className} ${fs}px (<15)`)
        if (el.scrollWidth > el.clientWidth + 1 && s.overflow !== 'visible' && s.textOverflow !== 'ellipsis') out.clipped.push(`${el.className || el.tagName}`)
      }
      if (kind !== 'tv' && kind !== 'desktop' && (el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.tagName === 'A')) {
        const b = el.getBoundingClientRect()
        if (b.width < 43.5 || b.height < 43.5) out.tap.push(`${el.className || el.tagName} ${Math.round(b.width)}x${Math.round(b.height)}`)
      }
    }
    const main = document.querySelector('.dbody, .djoin-d')
    out.body = main ? Math.round(main.getBoundingClientRect().width) : null
    out.rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize)
    return out
  }, kind)
  if (r.overflowX) note(vp, name, 'horizontal scroll')
  if (r.small.length) note(vp, name, 'small text: ' + [...new Set(r.small)].join('; '))
  if (r.clipped.length) note(vp, name, 'clipped text: ' + [...new Set(r.clipped)].join('; '))
  if (r.tap.length) note(vp, name, 'tap target <44: ' + [...new Set(r.tap)].join('; '))
  if (kind === 'tv' && r.body > 60 * r.rootFont + 2) note(vp, name, `content ${r.body}px wider than 60rem`)
  if (kind === 'desktop' && r.body > 72 * 16 + 2) note(vp, name, `content ${r.body}px wider than 72rem`)
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME ?? undefined })
for (const [vp, w, h, kind, scheme] of MATRIX) {
  const dir = `docs/screenshots/${vp}`
  mkdirSync(dir, { recursive: true })
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: kind === 'phone' || kind === 'tablet', colorScheme: scheme ?? 'dark' })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: `${dir}/${name}.png` }); await checks(page, vp, kind, name) }

  await page.goto(`${BASE}/join`); await page.waitForLoadState('networkidle')
  await shot('1-join')
  await page.fill('#invite-code', 'wrong'); await page.click('button[type=submit]'); await page.waitForSelector('#invite-code-error:not(:empty)')
  await shot('2-join-error')
  await page.goto(`${BASE}/join#code=${CODE}`); await page.waitForSelector('.welcome')
  if (page.url().includes('code=')) note(vp, 'welcome', 'code still in the address bar')
  await shot('3-welcome')
  await page.click('.welcome .btn'); await page.waitForSelector('.dbody h2')
  await shot('4-case')
  const tabs = await page.$('.tabbar')
  if (tabs) { await page.click('.tabbar__tab:nth-child(2)'); await page.waitForSelector('.gallery') }
  await shot('5-characters')
  await page.click('.polaroid-d >> nth=0'); await page.waitForSelector('dialog[open]')
  await shot('6-card')
  await page.keyboard.press('Escape'); await page.waitForSelector('dialog[open]', { state: 'detached' })
  if (tabs) await page.click('.tabbar__tab:nth-child(1)')
  await page.evaluate(() => { window.mysteryPreview.game.revealHint('h1-2'); window.mysteryPreview.emit('accusation.failed', { characterId: 'c3' }) })
  await page.waitForSelector('.outcome'); await shot('7-outcome')
  await page.keyboard.press('Escape'); await page.waitForSelector('.outcome', { state: 'detached' })
  if (kind === 'tv' || kind === 'desktop') {
    // keyboard drive: Tab must land on interactive elements with a visible ring
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab')
    const ring = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { tag: e.tagName, w: parseFloat(s.outlineWidth), style: s.outlineStyle } })
    if (!(ring.w >= 3 && ring.style !== 'none')) note(vp, 'keyboard', `focus ring weak: ${JSON.stringify(ring)}`)
    await shot('8-focus')
  }
  await page.evaluate(() => window.mysteryPreview.emit('investigation.ended')); await page.waitForSelector('.page--end')
  await shot('9-end')
  const ctx2 = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: kind === 'phone' || kind === 'tablet', colorScheme: scheme ?? 'dark' })
  const p2 = await ctx2.newPage()
  await p2.goto(`${BASE}/join#code=${CODE}`); await p2.waitForSelector('.welcome'); await p2.click('.welcome .btn'); await p2.waitForSelector('.dbody h2')
  await p2.evaluate(() => window.mysteryPreview.emit('investigation.canceled')); await p2.waitForSelector('.status-panel')
  await p2.waitForTimeout(400); await p2.screenshot({ path: `${dir}/10-abandoned.png` }); await checks(p2, vp, kind, '10-abandoned')
  await ctx2.close()
  if (errors.length) note(vp, 'console', errors.slice(0, 3).join(' | '))
  await ctx.close()
  console.log('done', vp)
}
await browser.close()
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'NO PROBLEMS')
