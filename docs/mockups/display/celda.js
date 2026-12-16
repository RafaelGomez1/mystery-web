/* ?kind=solved|exhausted &view=wall|phone &light=off|lamp|dip|on (freezes the reveal) &bar=0 */
const $ = (s) => document.querySelector(s)
const $$ = (s) => [...document.querySelectorAll(s)]
const q = new URLSearchParams(location.search)
const body = document.body
const WALK = [
  'La llamada de las 3:12 no se hizo desde casa de Clara Finch, como ella dijo, sino desde la cabina del andén 4.',
  'Esa noche el revisor no estaba de servicio. El billete de Elvira lo validó Clara, con el abono que había cogido de su abrigo.',
  'El barro de sus botas es del camino de la cantera. Por eso nadie la vio entrar.',
]
const COPY = {
  solved: { band: 'Habéis resuelto el caso.', line: 'Acertasteis al tercer intento', tried: 'Antes: Bob Harlow · Desmond Hale' },
  exhausted: { band: 'Caso sin resolver.', line: 'Tres tiros, tres fallos', tried: 'Acusasteis a Bob Harlow, Desmond Hale y Ada Blackwood' },
}

/* ---------- the door: one baked image and its plate (celda-render.html makes them) ---------- */
const door = () => `<span class="cell"><span class="cell__door"><img src="celda/puerta.webp" alt="" width="1360" height="1615"><img class="cell__plate cell__plate--solved" src="celda/placa-laton.webp" alt="Culpable" width="680" height="240"><img class="cell__plate cell__plate--exhausted" src="celda/placa-esmalte.webp" alt="Culpable" width="680" height="240"><span class="cell__name">Clara Finch</span></span></span>`
$$('[data-print]').forEach((el) => {
  el.innerHTML = `<span class="polaroid__photo"><img src="${portrait(BY_ID.clara)}" alt=""></span><span class="polaroid__name">Clara Finch</span><span class="tack"></span>${door()}`
})
const readAll = () => ($('#walk').innerHTML = $('#read').innerHTML = WALK.map((p) => `<p>${p}</p>`).join(''))

/* ---------- the app's real recordings, cut and levelled as in recordings.ts ---------- */
const TAKES = { solved: [0.087, 2.85, 0.107, -13], sting: [0.091, 1.63, 0.36, -13], stamp: [0.097, 0.55, 0.404, -18] }
const buffers = {}
let ctx, muted = false, playing = []
async function load() {
  ctx ??= new AudioContext()
  void ctx.resume()
  await Promise.all(Object.keys(TAKES).map(async (k) => (buffers[k] ??= await ctx.decodeAudioData(await (await fetch(`../../../src/display/sounds/${k === 'solved' ? 'cell-door' : k}.mp3`)).arrayBuffer()))))
}
function cue(name, after = 0) {
  if (muted || !buffers[name]) return
  const [start, length, peak, db] = TAKES[name]
  const src = ctx.createBufferSource(), g = ctx.createGain(), at = ctx.currentTime + 0.01 + after / 1000
  src.buffer = buffers[name]
  g.gain.setValueAtTime(10 ** (db / 20) / peak, at)
  g.gain.setValueAtTime(10 ** (db / 20) / peak, at + length * 0.7)
  g.gain.linearRampToValueAtTime(0, at + length)
  src.connect(g).connect(ctx.destination)
  src.start(at, start, length)
  playing.push(src)
}

/* ---------- playing ---------- */
let kind = COPY[q.get('kind')] ? q.get('kind') : 'solved'
let view = q.get('view') === 'phone' ? 'phone' : 'wall'
let slow = false
let job = new AbortController()
const sleep = (ms, s) => new Promise((ok, stop) => {
  if (s.aborted) return stop(s.reason)
  const t = setTimeout(ok, ms)
  s.addEventListener('abort', () => { clearTimeout(t); stop(s.reason) }, { once: true })
})
async function play(el, frames, ms, easing, s, onStart) {
  const a = el.animate(frames, { duration: ms, easing, fill: 'both' })
  // a slow screen draws its first frame late: the sound starts with it, and what follows waits for the real end
  await a.ready
  if (s.aborted) throw s.reason
  onStart?.()
  if (!slow) { await a.finished; if (s.aborted) throw s.reason; return }
  a.pause()
  const t0 = performance.now()
  for (let t = 0; t < ms; t = performance.now() - t0) { a.currentTime = t; await sleep(80 + Math.random() * 50, s) }
  a.currentTime = ms
}
const ready = (print) => Promise.all([...print.querySelectorAll('.cell img')].map((i) => i.decode().catch(() => {})))
/** The lamp strikes: on, one dip, on. Cuts, so a slow screen shows the same thing. */
async function strike(dark, s) {
  dark.dataset.light = 'lamp'
  await sleep(70, s)
  dark.dataset.light = 'dip'
  await sleep(60, s)
  dark.dataset.light = 'lamp'
}
/** Then the room: the only fade, one layer's opacity. */
async function roomUp(dark, ms, s) {
  body.classList.remove('is-dark')
  await play(dark, [{ opacity: 1 }, { opacity: 0 }], ms, 'ease-out', s)
  dark.dataset.light = 'on'
}
function rest() {
  job.abort()
  job = new AbortController()
  playing.forEach((p) => { try { p.stop() } catch { /* not started */ } })
  playing = []
  document.getAnimations().forEach((a) => a.cancel())
  $$('.v-dark').forEach((d) => (d.dataset.light = 'on'))
  body.classList.remove('is-playing', 'is-dark')
  body.dataset.show = view
  $('#title').hidden = true
  $('#title').dataset.step = 'dark'
  $('#title').className = `finale-title finale-title--${kind}`
  $('#acc').className = `acc is-final is-${kind}`
  $('#sheet').className = `fsheet fsheet--${kind}`
  $$('[data-print]').forEach((p) => (p.className = `polaroid finale-print finale-print--${kind}`))
  $('#band').textContent = COPY[kind].band
  $$('[data-line]').forEach((p) => (p.textContent = COPY[kind].line))
  $('.fboard__line').hidden = kind === 'exhausted'
  $$('[data-tried]').forEach((p) => (p.textContent = COPY[kind].tried))
  readAll()
  $$('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)))
  $$('.v-bar [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)))
}
const SLAM = 1280 // where the latch hits in cell-door.mp3, from the start of the cue

async function wall(s) {
  const title = $('#title'), dark = $('#dark')
  title.hidden = false
  $('#walk').innerHTML = ''
  await sleep(910, s)
  title.dataset.step = 'it'
  await sleep(500, s)
  title.dataset.step = 'name'
  cue('stamp')
  if (kind === 'exhausted') cue('sting', 200)
  await ready($('#wall [data-print]'))
  await sleep(1600, s)
  // the name goes out. In the dark, only the door: it rolls, and the latch hits.
  dark.dataset.light = 'off'
  body.classList.add('is-dark')
  title.hidden = true
  await sleep(200, s)
  cue('solved')
  await sleep(SLAM, s)
  // on the hit, the lamp: they are already behind bars
  await strike(dark, s)
  await sleep(1000, s)
  await roomUp(dark, 600, s)
  for (const text of WALK) {
    const p = document.createElement('p')
    $('#walk').append(p)
    p.className = 'is-typing'
    for (let i = 3; i < text.length + 3; i += 3) { p.textContent = text.slice(0, i); await sleep(66, s) }
    p.className = ''
    body.classList.remove('is-playing', 'is-dark')
    await sleep(900, s)
  }
}
/** No sound in the hand: a short dark, and the phone buzzes as the lamp comes on. */
async function phone(s) {
  const dark = $('#sheet-dark')
  dark.dataset.light = 'off'
  body.classList.add('is-dark')
  $('#sheet .fsheet__walk').animate([{ opacity: 0, transform: 'translateY(0.75rem)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 1400, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' })
  await ready($('#sheet [data-print]'))
  await sleep(650, s)
  navigator.vibrate?.(60)
  await strike(dark, s)
  await sleep(600, s)
  await roomUp(dark, 450, s)
}
async function run() {
  rest()
  const s = job.signal
  body.classList.add('is-playing')
  try {
    await load()
    await (view === 'phone' ? phone(s) : wall(s))
    body.classList.remove('is-playing', 'is-dark')
  } catch (e) { if (!s.aborted) throw e }
}
$('#play').addEventListener('click', run)
$$('[data-kind]').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.kind; run() }))
$$('.v-bar [data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; run() }))
const toggle = (id, set) => $(id).addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'
  e.currentTarget.setAttribute('aria-pressed', String(on))
  set(on)
})
toggle('#slow', (on) => (slow = on))
toggle('#mute', (on) => (muted = on))
addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'h') document.documentElement.classList.toggle('no-bar') })
if (q.get('bar') === '0') document.documentElement.classList.add('no-bar')
rest()
if (q.has('light')) body.classList.toggle('is-dark', q.get('light') !== 'on')
if (q.has('light')) $$('.v-dark').forEach((d) => (d.dataset.light = q.get('light')))
