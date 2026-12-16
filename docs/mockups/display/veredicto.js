/* Four light endings for a solved case. Each one is a short list of cues; nothing reads layout while it plays. */
const $ = (s) => document.querySelector(s)
const root = document.documentElement
const CULPRIT = 'clara'
const WRONG = ['bob', 'desmond']
const WALK = [
  'La llamada de las 3:12 no se hizo desde casa de Clara Finch, como ella dijo, sino desde la cabina del andén 4.',
  'Esa noche el revisor no estaba de servicio. El billete de Elvira lo validó Clara, con el abono que había cogido de su abrigo.',
  'El barro de sus botas es del camino de la cantera. Por eso nadie la vio entrar.',
]
const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
const IN = 'cubic-bezier(0.5, 0, 0.75, 0)'

const NOTES = {
  sello: 'Sello: el resto se apaga, el sello cae donde está la foto y el tablero cambia. Unos 2,5 s.',
  rotulo: 'Rótulo: corte a negro, «Fue», el nombre, y corte al informe. Casi no hay movimiento. Unos 3,1 s.',
  titular: 'Titular: la cinta cruza la pared con el nombre y sale por el otro lado. Unos 2,6 s.',
  carpetazo: 'Carpetazo: la carpeta se cierra de golpe, cae el sello y se levanta sobre el informe. Unos 3 s.',
}

/* ---------- the two boards ---------- */
const face = (c, extra = '') =>
  `<span class="polaroid__photo acc-card__photo"><img src="${portrait(c)}" alt="">${extra}</span><span class="polaroid__name">${c.name}</span><span class="tack"></span>`
const cols = Math.ceil(CAST.length / 2)
$('#grid').style.setProperty('--acc-cols', cols)
$('#grid').style.setProperty('--acc-rows', 2)
$('#grid').innerHTML =
  CAST.map((c) => {
    const out = WRONG.includes(c.id)
    return `<li class="polaroid acc-card${out ? ' is-accused' : ''}${c.id === CULPRIT ? ' is-culprit' : ''}">${face(c, out ? '<span class="acc-card__stamp">Inocente</span>' : '')}${c.id === CULPRIT ? '<span class="finale-stamp">Culpable</span>' : ''}</li>`
  }).join('') + '<li class="v-scrim" aria-hidden="true"></li>'
$('#print').innerHTML = face(BY_ID[CULPRIT]) + '<span class="finale-stamp">Culpable</span>'
$('#report').insertAdjacentHTML('afterbegin', '<span class="tack"></span>')
document.querySelectorAll('[data-tape]').forEach((el) => (el.innerHTML = `<span>${el.dataset.tape}</span>`.repeat(16)))

/* ---------- sound (the app's synthesized `stamp` and `solved`, roughly) ---------- */
let ctx
let muted = false
const ac = () => {
  if (muted) return null
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}
function tone(c, f, to, at, len, level, type = 'sine') {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(level, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + len + 0.02)
}
const thud = () => { const c = ac(); if (c) { tone(c, 120, 46, 0, 0.34, 0.8); tone(c, 320, 60, 0, 0.07, 0.3, 'square') } }
const chord = () => { const c = ac(); if (c) { [523, 659, 784].forEach((f, i) => tone(c, f, f, i * 0.14, 0.3, 0.06, 'sawtooth')); [1047, 784, 659, 262].forEach((f) => tone(c, f, f, 0.46, 1.3, 0.05, 'sawtooth')) } }
const switchOff = () => { const c = ac(); if (c) { tone(c, 900, 200, 0, 0.04, 0.3, 'square'); tone(c, 70, 38, 0.02, 1, 0.3) } }

/* ---------- playing ---------- */
let slow = false
let reduced = false
let job = new AbortController()
const sleep = (ms, s) => new Promise((ok, stop) => {
  if (s.aborted) return stop(s.reason)
  const t = setTimeout(ok, ms)
  s.addEventListener('abort', () => { clearTimeout(t); stop(s.reason) }, { once: true })
})
/** Plays one layer. "TV lenta" steps the same animation by hand, about ten uneven frames a second. */
async function play(el, frames, ms, easing, s) {
  if (s.aborted) throw s.reason
  const a = el.animate(frames, { duration: ms, easing, fill: 'both' })
  if (!slow) return sleep(ms, s)
  a.pause()
  const t0 = performance.now()
  for (let t = 0; t < ms; t = performance.now() - t0) {
    a.currentTime = t
    await sleep(80 + Math.random() * 50, s)
  }
  a.currentTime = ms
}
const show = (el, on = true) => (el.style.visibility = on ? 'visible' : '')
const fade = (el, a, b, ms, s) => play(el, [{ opacity: a }, { opacity: b }], ms, 'linear', s)
const stampIn = (el, rest, s) => play(el, [{ opacity: 0, transform: `${rest} scale(1.7)` }, { opacity: 1, transform: `${rest} scale(1)` }], 200, IN, s)

function band(after) {
  $('#band').innerHTML = after
    ? '<p class="band__prompt band__prompt--closing">Habéis resuelto el caso.</p>'
    : '<div class="band__head"><p class="band__chip band__chip--stage">Etapa 3 de 3</p><h1 class="band__title">El andén vacío</h1></div><p class="band__prompt" data-size="lg">¿Quién fue?</p>'
}
/** The one expensive frame: the whole wall changes at once, always behind an opaque layer. */
function swap() {
  root.classList.add('is-after')
  $('#body').dataset.view = 'end'
  band(true)
  $('#say').textContent = 'Caso resuelto. Fue Clara Finch.'
}
function reset() {
  job.abort()
  job = new AbortController()
  document.getAnimations().forEach((a) => a.cancel())
  root.classList.remove('is-after', 'is-playing')
  $('#body').dataset.view = 'accusation'
  for (const id of ['black', 'tape', 'folder', 'fue', 'who']) show($(`#${id}`), false)
  $('#walk').innerHTML = ''
  $('#say').textContent = ''
  band(false)
}

const SHOWS = {
  async sello(s) {
    await fade(document.querySelector('.v-scrim'), 0, 0.82, 300, s)
    await sleep(150, s)
    await stampIn(document.querySelector('#grid .finale-stamp'), '', s)
    thud()
    chord()
    await sleep(1250, s)
    await fade($('#sheet'), 0, 1, 180, s)
    swap()
    await sleep(60, s)
    await fade($('#sheet'), 1, 0, 320, s)
  },
  async rotulo(s) {
    show($('#black'))
    switchOff()
    const stamp = document.querySelector('#print .finale-stamp')
    stamp.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'both' })
    swap()
    await sleep(550, s)
    show($('#fue'))
    await sleep(650, s)
    show($('#who'))
    chord()
    await sleep(1500, s)
    show($('#black'), false)
    show($('#fue'), false)
    show($('#who'), false)
    await sleep(220, s)
    await stampIn(stamp, '', s)
    thud()
  },
  async titular(s) {
    const tape = $('#tape')
    show(tape)
    await play(tape, [{ transform: 'translateX(-100%)' }, { transform: 'none' }], 380, OUT, s)
    show($('#black'))
    thud()
    chord()
    swap()
    await sleep(1700, s)
    show($('#black'), false)
    await sleep(60, s)
    await play(tape, [{ transform: 'none' }, { transform: 'translateX(100%)' }], 420, IN, s)
    show(tape, false)
  },
  async carpetazo(s) {
    const folder = $('#folder')
    show(folder)
    await play(folder, [{ transform: 'translateY(-100%)' }, { transform: 'none' }], 300, IN, s)
    thud()
    swap()
    await sleep(450, s)
    await stampIn($('#fstamp'), 'translate(-50%, -50%) rotate(-7deg)', s)
    thud()
    chord()
    await sleep(1500, s)
    await play(folder, [{ transform: 'none' }, { transform: 'translateY(-100%)' }], 460, IN, s)
    show(folder, false)
  },
}

/** The report, as today: typed, a paragraph at a time. */
async function tell(s) {
  for (const text of WALK) {
    const p = document.createElement('p')
    $('#walk').append(p)
    if (reduced) { p.textContent = text; await sleep(400, s); continue }
    p.className = 'is-typing'
    for (let i = 3; i < text.length + 3; i += 3) {
      p.textContent = text.slice(0, i)
      await sleep(66, s)
    }
    p.className = ''
    await sleep(900, s)
  }
}
async function run(name) {
  reset()
  const s = job.signal
  document.querySelectorAll('[data-play]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.play === name)))
  root.classList.add('is-playing')
  try {
    if (reduced) {
      await sleep(400, s)
      swap()
      chord()
      await fade($('#after'), 0, 1, 260, s)
    } else {
      await sleep(600, s) // a breath on the board before it starts, for review only
      await SHOWS[name](s)
    }
    root.classList.remove('is-playing')
    $('#note').textContent = NOTES[name]
    await sleep(250, s)
    await tell(s)
  } catch (e) {
    if (!s.aborted) throw e
  }
}

document.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => run(b.dataset.play)))
const toggle = (id, set) => $(id).addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'
  e.currentTarget.setAttribute('aria-pressed', String(on))
  set(on)
})
toggle('#slow', (on) => (slow = on))
toggle('#reduced', (on) => (reduced = on))
toggle('#mute', (on) => (muted = on))
$('#reset').addEventListener('click', reset)
addEventListener('keydown', (e) => {
  const name = Object.keys(SHOWS)[Number(e.key) - 1]
  if (name) void run(name)
  else if (e.key.toLowerCase() === 'h') root.classList.toggle('no-bar')
})
band(false)
