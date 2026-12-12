// Mockup: the moment between an accepted display code and the board. Two variants, one timeline each.
const $ = (s) => document.querySelector(s)
const params = new URLSearchParams(location.search)
const body = document.body
const CODE = '48271935'

let variant = params.get('v') === 'b' ? 'b' : 'a'
let reduced = params.get('rm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches
if (params.get('chrome') === '0') body.dataset.chrome = 'off'

let run = 0
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const easeOut = (t) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp01 = (t) => Math.min(1, Math.max(0, t))

/** Runs `frame(t)` with t from 0 to 1 over `ms`; stops early when a newer run started. */
function tween(ms, frame, token) {
  return new Promise((resolve) => {
    const start = performance.now()
    const step = (now) => {
      if (token !== run) return resolve()
      const t = clamp01((now - start) / ms)
      frame(t)
      if (t < 1) requestAnimationFrame(step)
      else resolve()
    }
    requestAnimationFrame(step)
  })
}

let cueTimer
function cue(text) {
  const el = $('.cue')
  el.textContent = '♪ ' + text
  el.classList.add('is-on')
  clearTimeout(cueTimer)
  cueTimer = setTimeout(() => el.classList.remove('is-on'), 900)
}

function reset() {
  body.dataset.phase = 'join'
  const join = $('.join')
  join.classList.remove('is-accepted')
  join.querySelectorAll('.join__slot').forEach((s) => { s.textContent = '·'; s.classList.remove('is-filled') })
  $('.join__status').textContent = ''
  $('#go').textContent = 'Entrar'
  $('#go').classList.remove('is-pressed')
  // A
  const dark = $('.lamp-dark')
  dark.style.opacity = '0'
  dark.style.setProperty('--r', '0px')
  $('.lamp-warm').style.opacity = '0'
  const lamp = $('.lamp')
  lamp.classList.remove('is-on')
  lamp.style.transform = 'translateY(-110%)'
  $('.chain').style.transform = 'translateY(-110%)'
  // B
  $('.corridor').style.transform = ''
  $('.corridor').style.opacity = '0'
  $('.leaf').style.transform = ''
  $('.leaf').style.setProperty('--shade', '0')
  $('.leaf__handle i').style.transform = ''
  $('.doorway__spill').style.opacity = '0'
  $('.stage-board').style.transform = ''
  sizeDoor()
}

function finish() {
  body.dataset.phase = 'end'
  $('.stage-board').style.transform = ''
}

/* ---------- A · Luz en la sala ---------- */
async function lights(token) {
  const dark = $('.lamp-dark'), warm = $('.lamp-warm'), lamp = $('.lamp'), chain = $('.chain')
  const vw = innerWidth, vh = innerHeight, big = Math.hypot(vw, vh) * 1.6

  if (reduced) {
    // Reduced motion: the room is dark for a beat, then the light simply comes up. No lamp, no swing.
    dark.style.opacity = '1'
    await sleep(250)
    cue('Interruptor · clic')
    await tween(450, (t) => { dark.style.opacity = String(1 - t) }, token)
    return
  }

  // 1 · lights out: the card goes with the room
  await tween(260, (t) => { dark.style.opacity = String(t) }, token)
  // 2 · chain and lamp drop into view (still unlit silhouettes)
  await tween(360, (t) => {
    const y = (1 - easeOut(t)) * -110
    lamp.style.transform = `translateY(${y}%)`
    chain.style.transform = `translateY(${y}%)`
  }, token)
  // 3 · the chain is tugged: click, the lamp comes on and starts swinging from the tug
  await tween(180, (t) => { chain.style.transform = `translateY(${Math.sin(t * Math.PI) * 1.4}rem)` }, token)
  cue('Cadena · clic')
  const L = vh * 0.62 // distance from the anchor to the pool of light
  const swing = (ms) => 9 * Math.exp(-ms / 650) * Math.cos((2 * Math.PI * ms) / 1150)
  const place = (ms) => {
    const deg = swing(ms)
    lamp.style.transform = `rotate(${deg}deg)`
    const lx = vw / 2 + Math.sin((-deg * Math.PI) / 180) * L
    dark.style.setProperty('--lx', `${lx}px`)
    warm.style.setProperty('--lx', `${lx}px`)
  }
  // the filament catches: on, a brief drop, on for good (two blinks, bulb only)
  lamp.classList.add('is-on')
  const t0 = performance.now()
  const flick = (async () => { await sleep(70); lamp.classList.remove('is-on'); await sleep(80); lamp.classList.add('is-on'); cue('Bombilla · zumbido') })()
  // 4 · the pool of light opens over the board while the lamp settles
  await tween(1700, (t) => {
    place(performance.now() - t0)
    const r = 60 + easeOut(t) * big
    dark.style.setProperty('--r', `${r}px`)
    warm.style.opacity = String(Math.min(1, t * 3) * 0.9)
  }, token)
  await flick
  // 5 · the lamp is drawn up out of frame and the warm cast fades: the room is lit
  await tween(420, (t) => {
    const e = easeInOut(t)
    lamp.style.transform = `translateY(${-e * 110}%)`
    chain.style.transform = `translateY(${-e * 110}%)`
    warm.style.opacity = String(0.9 * (1 - t))
    dark.style.opacity = String(1 - t)
  }, token)
}

/* ---------- B · La puerta de la brigada ---------- */
function sizeDoor() {
  const vw = innerWidth, vh = innerHeight
  const h = Math.min(vh * 0.82, (vw * 0.84) / 0.5)
  const w = h * 0.5
  const scene = $('.door-scene')
  scene.style.setProperty('--dw', `${w}px`)
  scene.style.setProperty('--dh', `${h}px`)
  return { w, h, vw, vh }
}

async function door(token) {
  const corridor = $('.corridor'), leaf = $('.leaf'), handle = $('.leaf__handle i'), spill = $('.doorway__spill'), board = $('.stage-board')
  const { w, h, vw, vh } = sizeDoor()

  if (reduced) {
    // Reduced motion: the door is seen for a beat, the lock sounds, then it fades to the board.
    corridor.style.opacity = '1'
    await sleep(600)
    cue('Cerradura · clac')
    await tween(450, (t) => { corridor.style.opacity = String(1 - t) }, token)
    return
  }

  // 1 · the corridor: the door stands in the dark, the lit board blurred behind its glass
  board.style.transform = 'scale(0.9)'
  await tween(320, (t) => { corridor.style.opacity = String(t) }, token)
  await sleep(260)
  // 2 · the lock: the handle goes down, the door gives a little
  cue('Cerradura · clac')
  await tween(170, (t) => { handle.style.transform = `rotate(${-38 * easeOut(t)}deg)` }, token)
  await tween(140, (t) => { leaf.style.transform = `rotateY(${-3 * Math.sin(t * Math.PI / 2)}deg)` }, token)
  // 3 · the door swings in; the room's light spills through the opening
  cue('Bisagra · chirrido corto')
  const swing = tween(950, (t) => {
    const e = easeInOut(t)
    leaf.style.transform = `rotateY(${-3 - e * 100}deg)`
    leaf.style.setProperty('--shade', String(e * 0.6))
    handle.style.transform = `rotate(${-38 * (1 - clamp01(t * 3))}deg)`
    spill.style.opacity = String(Math.sin(t * Math.PI) * 0.9)
  }, token)
  await sleep(420)
  // 4 · we walk through: the corridor wall grows past the screen and the board settles to its size
  const s = Math.max(vw / w, vh / h) * 1.25
  await tween(1150, (t) => {
    const e = easeInOut(t)
    corridor.style.transform = `scale(${1 + (s - 1) * e})`
    corridor.style.opacity = String(t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2)
    board.style.transform = `scale(${0.9 + 0.1 * e})`
  }, token)
  await swing
}

/* ---------- timeline ---------- */
async function play() {
  const token = ++run
  reset()
  body.dataset.variant = variant
  const slots = [...document.querySelectorAll('.join__slot')]
  await sleep(400)
  for (let i = 0; i < CODE.length; i++) {
    if (token !== run) return
    slots[i].textContent = CODE[i]
    slots[i].classList.add('is-filled')
    await sleep(110)
  }
  $('#go').classList.add('is-pressed')
  $('#go').textContent = 'Entrando…'
  await sleep(450)
  if (token !== run) return
  // Accepted (shared by both variants): brass slots and a check line, held long enough to read.
  $('.join').classList.add('is-accepted')
  $('.join__status').textContent = 'Acceso concedido'
  $('#go').classList.remove('is-pressed')
  cue('Código aceptado')
  await sleep(650)
  if (token !== run) return
  body.dataset.phase = 'moment'
  if (variant === 'a') await lights(token)
  else await door(token)
  if (token === run) finish()
}

/* Any key or click on the scene skips to the board (the real wall does the same). */
function skip() {
  if (body.dataset.phase !== 'moment') return
  run++
  finish()
}
addEventListener('keydown', (e) => { if (!e.target.closest?.('.mock')) skip() })
addEventListener('pointerdown', (e) => { if (!e.target.closest('.mock')) skip() })

function syncControls() {
  document.querySelectorAll('.mock__seg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === variant)))
  $('#rm').checked = reduced
}
document.querySelectorAll('.mock__seg button').forEach((b) => b.addEventListener('click', () => { variant = b.dataset.v; syncControls(); play() }))
$('#play').addEventListener('click', play)
$('#rm').addEventListener('change', (e) => { reduced = e.target.checked; play() })
addEventListener('resize', () => { if (body.dataset.phase === 'join') sizeDoor() })

syncControls()
body.dataset.variant = variant
if (params.get('at') === 'end') { reset(); finish() } else play()
