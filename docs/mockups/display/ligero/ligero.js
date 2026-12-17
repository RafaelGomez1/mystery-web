import { assignSlots, layoutDesk } from './real/deskLayout.js'
import { play, sleep } from './real/motion.js'
import { PerfRecorder } from './real/perfRecorder.js'
import { nearest, useRemote } from './real/remote.js'
import { flyValues, pad, printLines, showPrinted, tearOff, teletypeParts } from './real/teletypeMotion.js'

const $ = (s, root = document) => root.querySelector(s)
const $$ = (s, root = document) => [...root.querySelectorAll(s)]
const look = document.body.dataset
const never = new AbortController().signal
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------- The board: the app's layout over invented people ---------- */
const PEOPLE = [
  ['Aurora Lis', 38, ['Dice que no oyó el teléfono.']], ['Elías Corvo', 205, []], ['Tomás Prado', 150, ['Guantes', 'Salió a las 3:05']], ['Inés Valcárcel', 330, []],
  ['Don Aurelio', 110, ['Dormía en casa']], ['Mercedes Ortiz', 285, []], ['Simón Rey', 15, ['Tenía llave']], ['Clara Beltrán', 180, []],
]
/** A 400 px bitmap, as a real portrait is, not a drawing the TV would have to repaint. */
function portrait(hue) {
  const c = document.createElement('canvas')
  c.width = c.height = 400
  const x = c.getContext('2d')
  const bg = x.createLinearGradient(0, 0, 400, 400)
  bg.addColorStop(0, `hsl(${hue} 18% 62%)`); bg.addColorStop(1, `hsl(${hue} 22% 34%)`)
  x.fillStyle = bg; x.fillRect(0, 0, 400, 400)
  x.fillStyle = `hsl(${hue} 20% 20%)`
  x.beginPath(); x.ellipse(200, 410, 150, 130, 0, 0, 7); x.fill()
  x.fillStyle = `hsl(${hue} 24% 76%)`
  x.beginPath(); x.ellipse(200, 180, 72, 92, 0, 0, 7); x.fill()
  return c.toDataURL('image/jpeg', 0.9)
}
const tack = (id) => `<svg class="tack" viewBox="-12 -12 24 24" aria-hidden="true"><defs>
<radialGradient id="${id}d" cx="36%" cy="32%" r="70%"><stop offset="0" stop-color="#fff4cc"/><stop offset=".22" stop-color="#f0d27e"/><stop offset=".55" stop-color="#c99a3c"/><stop offset=".85" stop-color="#7d5c1c"/><stop offset="1" stop-color="#4d3810"/></radialGradient>
<linearGradient id="${id}r" x1=".2" y1=".1" x2=".8" y2=".95"><stop offset="0" stop-color="#fbe7a6"/><stop offset=".45" stop-color="#b98b33"/><stop offset="1" stop-color="#3f2d0b"/></linearGradient></defs>
<ellipse cx="2.6" cy="3.6" rx="10" ry="9.4" opacity=".32"/><ellipse cx="1.4" cy="2" rx="10" ry="9.6" opacity=".55"/><circle r="10" fill="url(#${id}r)"/><circle r="8.4" fill="url(#${id}d)"/>
<circle r="8.4" fill="none" stroke="#3f2d0b" stroke-opacity=".55" stroke-width=".6"/><ellipse cx="-3.2" cy="-3.6" rx="2.6" ry="1.5" fill="#fff" opacity=".85" transform="rotate(-40 -3.2 -3.6)"/></svg>`

const people = PEOPLE.map(([name, hue, notes], i) => ({ id: `c${i}`, name, img: portrait(hue), notes: notes.map((text, n) => ({ id: `c${i}n${n}`, text })) }))
const islands = people.map((p) => ({ id: p.id, noteIds: p.notes.map((n) => n.id) }))
const slots = assignSlots(new Map(), islands)

function drawBoard() {
  const board = $('#board')
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const spots = new Map(layoutDesk(board.clientWidth / rem, board.clientHeight / rem, islands, slots).islands.map((s) => [s.id, s]))
  const at = document.activeElement?.dataset?.id
  $('.dk-islands').innerHTML = people.map((p) => {
    const s = spots.get(p.id)
    if (!s) return ''
    const notes = p.notes.map((n) => {
      const q = s.notes.find((o) => o.id === n.id)
      return q ? `<li class="dk-note" style="left:${q.x}rem;top:${q.y}rem;width:${s.nw}rem;z-index:${q.z};--rot:${q.rot}deg"><span class="dk-note__shadow"></span><div class="dk-note__paper"><div class="dk-note__text">${n.text}</div></div></li>` : ''
    }).join('')
    return `<li class="dk-island"><button type="button" class="polaroid dk-polaroid" data-id="${p.id}" aria-label="${p.name}" style="left:${s.x}rem;top:${s.y}rem;width:${s.pw}rem;--tilt:${s.tilt}deg"><span class="polaroid__photo"><img src="${p.img}" alt="" width="400" height="400"></span><span class="polaroid__name">${p.name}</span>${tack(p.id)}</button>${notes ? `<ul class="dk-notes">${notes}</ul>` : ''}</li>`
  }).join('')
  // Worked out from the card's known width, not read back from the page: the TV gave a wrong box for the strip here.
  const ruler = document.createElement('canvas').getContext('2d')
  ruler.font = '400 100px "League Gothic"'
  for (const p of people) {
    const s = spots.get(p.id)
    if (!s) continue
    const el = $(`[data-id="${p.id}"] .polaroid__name`)
    const card = s.pw * rem
    const width = card * 0.898
    const height = card * 0.244
    const natural = ruler.measureText(p.name.toUpperCase()).width / 100 + 0.05 * p.name.length
    Object.assign(el.style, { flex: 'none', width: `${width}px`, height: `${height}px`, fontSize: `${Math.min(Math.max(0.75 * rem, height * 0.62), (width / natural) * 0.96)}px` })
  }
  for (const el of $$('.dk-note__text')) {
    const box = el.parentElement
    for (let size = 1.15; size >= 0.75; size -= 0.05) {
      el.style.fontSize = `${size}rem`
      if (el.offsetTop + el.offsetHeight <= box.clientHeight && el.scrollWidth <= el.clientWidth + 1) break
    }
  }
  boxes = null
  if (at) $(`[data-id="${at}"]`)?.focus()
}

/* ---------- Moving between portraits ---------- */
let boxes = null
// Light: where the portraits hang is measured once, not on every press. Anything else is the app's own remote code.
addEventListener('keydown', (e) => {
  const from = document.activeElement
  if (look.anillo !== 'ligero' || !from?.matches('.dk-polaroid') || !e.key.startsWith('Arrow')) return
  boxes ??= $$('.dk-polaroid').map((el) => ({ el, box: el.getBoundingClientRect() }))
  const others = boxes.filter((b) => b.el !== from)
  const next = others[nearest(boxes.find((b) => b.el === from).box, others.map((o) => o.box), e.key)]
  if (!next) return
  e.preventDefault()
  next.el.focus({ preventScroll: innerWidth >= 900 })
})
useRemote()

/* ---------- The ticket ---------- */
const ORDER = ['head', 'route', 'rule', 'stage', 'title', 'patrol', 'time', 'status', 'end']
const TARGETS = { stage: '.band__chip--stage', title: '.band__title', patrol: '.band__badge span' }
const row = (id, label, value, fly = '', kind = '') => `<p data-line="${id}" class="teletype__line ${kind}"><span>${label}</span>${value ? `<span class="teletype__value"${fly && ` data-key="${fly}"`}>${value}</span>` : ''}</p>`

function ticket(light) {
  $('#moment').innerHTML = `<div class="teletype${light ? ' teletype--ligero' : ''}"><div class="teletype__desk"></div><div class="teletype__machine" aria-hidden="true"><div class="teletype__window"><div class="teletype__sheet">
${row('head', 'Central de investigación', '', '', 'teletype__line--head')}${row('route', 'De: Comisaría · A: Tablero')}<p data-line="rule" class="teletype__line teletype__line--rule"></p>${row('stage', pad('Etapa'), '1 de 3', 'stage')}${row('title', pad('Asunto'), 'La última llamada', 'title')}${row('patrol', pad('Patrulla'), '3 de servicio', 'patrol')}${row('time', pad('Hora'), '21:40')}${row('status', pad('Tablero'), 'Conectado')}${row('end', 'Fin del mensaje ■■■')}
</div></div><div class="teletype__platen"><span>Central · Teletipo</span></div></div><div class="teletype__layer" aria-hidden="true"></div></div>`
  return teletypeParts({ current: $('.teletype') })
}

/** One animation for the whole print, worked out beforehand: the browser moves a finished picture and redraws nothing. */
async function slideOut(sheet, signal) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const height = sheet.offsetHeight
  const stops = [{ at: 0, y: height }]
  let t = 0
  for (const id of ORDER) {
    const el = $(`[data-line="${id}"]`, sheet)
    // The same time a line takes today, so the printer's sound still fits.
    const ms = id === 'rule' ? 120 : el.textContent.length * 6
    const y = id === ORDER.at(-1) ? 0 : Math.max(0, height - (el.offsetTop + el.offsetHeight) - 0.55 * rem)
    stops.push({ at: t, y: stops.at(-1).y }, { at: t + Math.min(110, ms), y })
    t += ms + 40
  }
  stops.push({ at: t, y: 0 })
  await play(sheet, stops.map((s) => ({ translate: `0 ${s.y}px`, offset: s.at / t })), { duration: t, easing: 'linear' }, signal)
}

let busy = false
async function arrive() {
  const light = look.mensaje === 'ligero'
  const parts = ticket(light)
  if (reduced) {
    await showPrinted(parts.sheet, ORDER, {}, never)
    await sleep(1400, never)
  } else {
    if (light) await slideOut(parts.sheet, never)
    else await printLines(parts.sheet, ORDER, {}, never)
    endPrint?.()
    await tearOff(parts.sheet, never)
    await flyValues(parts, { target: (key) => $(TARGETS[key]) }, never)
  }
  $('#moment').innerHTML = ''
}
let endPrint = null

/* ---------- Measuring: the app's own recorder, one run at a time ---------- */
async function watch(job) {
  const recorder = new PerfRecorder()
  let on = true
  const end = recorder.begin('run', performance.now())
  const tick = () => { if (on) { recorder.frame(performance.now()); requestAnimationFrame(tick) } }
  requestAnimationFrame(tick)
  const stop = () => { if (on) { on = false; end(performance.now()) } }
  await job(stop)
  stop()
  return recorder.figures().spans.run
}
const CASES = [
  { id: 'hoy', name: 'como hoy', fondo: 'hoy', otro: 'hoy' },
  { id: 'fondo', name: 'solo fondo plano', fondo: 'ligero', otro: 'hoy' },
  { id: 'todo', name: 'todo ligero', fondo: 'ligero', otro: 'ligero' },
]
const paint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))

async function measure() {
  const before = { ...look }
  const found = { retrato: { hoy: [], fondo: [], todo: [] }, mensaje: { hoy: [], fondo: [], todo: [] } }
  const cards = $$('.dk-polaroid')
  // There and back, so no version always goes first; the first lap only warms up.
  for (const [lap, cases] of [CASES, CASES, [...CASES].reverse()].entries()) {
    for (const c of cases) {
      Object.assign(look, { fondo: c.fondo, anillo: c.otro, mensaje: c.otro })
      document.activeElement.blur()
      await paint(); await sleep(400, never)
      for (const card of lap ? cards : cards.slice(0, 3)) {
        const run = await watch(() => { card.focus({ preventScroll: true }); return sleep(500, never) })
        if (lap) found.retrato[c.id].push(run)
        await sleep(120, never)
      }
      if (!lap) continue
      found.mensaje[c.id].push(await watch(async (stop) => { endPrint = stop; await arrive(); endPrint = null }))
    }
  }
  Object.assign(look, before)
  return found
}

const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]
function show(found) {
  const cell = (ms) => `<td${ms > 100 ? ' class="is-over"' : ''}>${Math.round(ms)}</td>`
  const rows = Object.entries({ retrato: 'Retrato', mensaje: 'Mensaje' }).flatMap(([kind, label]) => CASES.map((c) => {
    const runs = found[kind][c.id]
    return `<tr><td>${label}: ${c.name}</td><td>${runs.length}</td>${cell(mid(runs.map((r) => r.freeze)))}${cell(Math.max(...runs.map((r) => r.freeze)))}<td>${Math.round(mid(runs.map((r) => r.lost)) * 100)}%</td></tr>`
  }))
  const version = navigator.userAgent.match(/Chrome\/(\d+)/)?.[1] ?? '?'
  const box = $('#results')
  box.hidden = false
  box.innerHTML = `<div class="mk-results" role="dialog" aria-modal="true" aria-label="Resultado"><h2>Resultado</h2><p>Chrome ${version} · ${innerWidth}×${innerHeight} a ${devicePixelRatio}x. Parón más largo, en ms (meta: 100).</p>
<table><thead><tr><th>Animación</th><th>Veces</th><th>Típico</th><th>Peor</th><th>Perdido</th></tr></thead><tbody>${rows.join('')}</tbody></table><button type="button">Cerrar</button></div>`
  const close = () => { box.hidden = true; box.innerHTML = ''; $('#measure').focus() }
  const button = $('button', box)
  button.onclick = close
  box.onkeydown = (e) => { if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); close() } }
  button.focus()
}

/* ---------- Controls ---------- */
let blocked = false
for (const type of ['keydown', 'pointerdown', 'mousedown', 'click']) addEventListener(type, (e) => { if (blocked && !(e.metaKey || e.ctrlKey || e.altKey)) { e.preventDefault(); e.stopImmediatePropagation() } }, true)
async function only(job, home) {
  if (busy) return
  busy = blocked = true
  try { await job() } finally { busy = blocked = false; home?.focus() }
}
function choose(version) {
  Object.assign(look, { fondo: version, anillo: version, mensaje: version })
  for (const b of $$('[data-version]')) b.setAttribute('aria-pressed', String(b.dataset.version === version))
}
for (const b of $$('[data-version]')) b.onclick = () => choose(b.dataset.version)
$('#print').onclick = () => only(arrive, $('#print'))
$('#measure').onclick = async () => {
  let found
  await only(async () => { found = await measure() })
  show(found)
}

await document.fonts.ready
await Promise.all(['400 1rem "League Gothic"', '600 1rem Caveat', '700 1rem "JetBrains Mono"', '400 1rem "JetBrains Mono"'].map((f) => document.fonts.load(f)))
drawBoard()
let width = innerWidth, height = innerHeight
addEventListener('resize', () => { if (innerWidth !== width || Math.abs(innerHeight - height) > 120) { width = innerWidth; height = innerHeight; drawBoard() } })
$('.dk-polaroid').focus()
