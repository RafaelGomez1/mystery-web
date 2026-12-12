// Mockup: the moment between an accepted display code and the board. Two variants, one timeline each.
const $ = (s) => document.querySelector(s)
const params = new URLSearchParams(location.search)
const body = document.body
const CODE = '48271935'

let variant = /^[a-g]$/.test(params.get('v') ?? '') ? params.get('v') : 'a'
let reduced = params.get('rm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches
if (params.get('chrome') === '0') body.dataset.chrome = 'off'

let run = 0
// ?slow=N stretches every duration N times (for inspecting frames).
const SLOW = Math.max(1, Number(params.get('slow')) || 1)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms * SLOW))
const easeOut = (t) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp01 = (t) => Math.min(1, Math.max(0, t))

/** Runs `frame(t)` with t from 0 to 1 over `ms`; stops early when a newer run started. */
function tween(ms, frame, token) {
  ms *= SLOW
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
  delete body.dataset.join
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
  // C
  buildSlats()
  $('.blinds').style.transform = ''
  $('.blinds__cord').style.transform = ''
  $('.blinds__glow').style.opacity = '0'
  $('.blinds-scene').style.opacity = ''
  // D
  $('.tty__lines').innerHTML = ''
  $('.tty__sheet').classList.remove('is-torn')
  $('.tty__sheet').style.transform = ''
  $('.tty__pin').style.scale = '0'
  $('.tty-scene').style.opacity = ''
  $('.tty-scene').style.transform = ''
  $('.tty-scene').style.background = ''
  $('.tty').style.transform = ''
  $('.tty').style.opacity = ''
  document.querySelectorAll('.tty__flyer').forEach((f) => f.remove())
  const ttySheet = $('.tty__sheet')
  if (!ttySheet.closest('.tty__window')) $('.tty__window').appendChild(ttySheet)
  ttySheet.style.boxShadow = ''
  document.querySelectorAll('.tty__float').forEach((f) => f.remove())
  const bd = boardDoc()
  if (bd) Object.values(HEADER_TARGETS).forEach((sel) => { const el = bd.querySelector(sel); if (el) el.style.opacity = '' })
  // E
  sizeLocker()
  buildDial()
  $('.locker-wall').style.transform = ''
  $('.locker-scene').style.opacity = ''
  $('.locker').style.transform = ''
  $('.locker').style.setProperty('--shade', '0')
  $('.locker__handle i').style.transform = ''
  document.querySelectorAll('.locker__bolt').forEach((b) => (b.style.transform = ''))
  // F
  boardPieces().forEach((el) => { el.getAnimations().forEach((a) => a.cancel()); el.style.opacity = '' })
  // G
  $('.mirror__dark').style.opacity = ''
  $('.mirror__reflect').style.opacity = ''
  $('.mirror__sheen').style.opacity = ''
  $('.mirror__frame').style.transform = ''
  $('.mirror-scene').style.opacity = ''
}

/** The scene now covers the screen: the code screen underneath can go. */
function covered() {
  body.dataset.join = 'off'
}

function finish() {
  body.dataset.phase = 'end'
  document.querySelectorAll('.tty__float').forEach((f) => f.remove())
  document.querySelectorAll('.tty__flyer').forEach((f) => f.remove())
  const fd = boardDoc()
  if (fd) Object.values(HEADER_TARGETS).forEach((sel) => { const el = fd.querySelector(sel); if (el) el.style.opacity = '' })
  $('.stage-board').style.transform = ''
  boardPieces().forEach((el) => { el.getAnimations().forEach((a) => a.finish()); el.style.opacity = '' })
}

/* ---------- A · Luz en la sala ---------- */
async function lights(token) {
  const dark = $('.lamp-dark'), warm = $('.lamp-warm'), lamp = $('.lamp'), chain = $('.chain')
  const vw = innerWidth, vh = innerHeight, big = Math.hypot(vw, vh) * 1.6

  if (reduced) {
    // Reduced motion: the room is dark for a beat, then the light simply comes up. No lamp, no swing.
    dark.style.opacity = '1'
    covered()
    await sleep(250)
    cue('Interruptor · clic')
    await tween(450, (t) => { dark.style.opacity = String(1 - t) }, token)
    return
  }

  // 1 · lights out: the card goes with the room
  await tween(260, (t) => { dark.style.opacity = String(t) }, token)
  covered()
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
    covered()
    await sleep(600)
    cue('Cerradura · clac')
    await tween(450, (t) => { corridor.style.opacity = String(1 - t) }, token)
    return
  }

  // 1 · the corridor: the door stands in the dark, the lit board blurred behind its glass
  board.style.transform = 'scale(0.9)'
  await tween(320, (t) => { corridor.style.opacity = String(t) }, token)
  covered()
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

/* ---------- C · Persianas ---------- */
const SLATS = 16
function buildSlats() {
  const box = $('.blinds__slats')
  box.style.setProperty('--n', SLATS)
  box.innerHTML = '<i></i>'.repeat(SLATS)
  box.querySelectorAll('i').forEach((s) => s.style.setProperty('--k', '0.97'))
}

async function blinds(token) {
  const scene = $('.blinds-scene'), slats = [...document.querySelectorAll('.blinds__slats i')], cord = $('.blinds__cord'), stack = $('.blinds'), glow = $('.blinds__glow')
  scene.style.opacity = '0'
  if (reduced) {
    scene.style.opacity = '1'
    covered()
    await sleep(400)
    cue('Persiana · cordón')
    await tween(450, (t) => { scene.style.opacity = String(1 - t) }, token)
    return
  }
  // 1 · the room behind shut blinds: only slits of light between the slats
  await tween(260, (t) => { scene.style.opacity = String(t) }, token)
  covered()
  await sleep(200)
  // 2 · the cord is pulled
  cue('Cordón')
  await tween(200, (t) => { cord.style.transform = `translateY(${Math.sin(t * Math.PI) * 1.6}rem)` }, token)
  // 3 · the slats tilt open, top to bottom; light comes through in bands
  cue('Lamas · clac-clac-clac')
  const each = 420, stagger = 34
  await tween(each + stagger * SLATS, (t) => {
    const ms = t * (each + stagger * SLATS)
    slats.forEach((s, i) => {
      const k = easeOut(clamp01((ms - i * stagger) / each))
      s.style.setProperty('--k', String(0.97 - 0.85 * k))
    })
    glow.style.opacity = String(t)
  }, token)
  await sleep(280)
  // 4 · the blind is drawn up and away
  cue('Persiana · sube')
  await tween(560, (t) => {
    const e = easeInOut(t)
    stack.style.transform = `translateY(${-e * 105}%)`
    cord.style.transform = `translateY(${-e * 105}vh)`
    glow.style.opacity = String(1 - t)
  }, token)
}

/* ---------- D · Teletipo ---------- */
// In the app these come from the investigation state the Display has just loaded. `key` marks the values the board's
// header shows too: the "to the header" ending flies them there.
const TELEX = [
  { text: 'CENTRAL DE INVESTIGACIÓN', kind: 'head' },
  { text: 'DE: COMISARÍA  A: TABLERO' },
  { text: '----------------------------' },
  { text: 'CASO ....... THE CONFESSION', key: 'case', value: 'THE CONFESSION' },
  { text: 'ETAPA ...... 2 DE 3', key: 'stage', value: '2 DE 3' },
  { text: 'PATRULLA ... 4 DETECTIVES', key: 'patrol', value: '4 DETECTIVES' },
  { text: 'HORA ....... 21:47' },
  { text: 'TABLERO .... CONECTADO' },
  { text: 'FIN DEL MENSAJE  ■■■' },
]
// Where each value lives on the board (selectors in tablero.html).
const HEADER_TARGETS = { case: '.wall-title', stage: '.tag--brass', patrol: '.live > span:nth-child(2)' }

let dEnd = ['fade', 'tilt', 'morph'].includes(params.get('end')) ? params.get('end') : 'morph'

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
function lineHTML(line) {
  if (!line.key) return esc(line.text)
  const at = line.text.lastIndexOf(line.value)
  return esc(line.text.slice(0, at)) + `<span class="tty__val" data-key="${line.key}">${esc(line.value)}</span>`
}

async function teletype(token) {
  const scene = $('.tty-scene'), lines = $('.tty__lines'), sheet = $('.tty__sheet'), pin = $('.tty__pin')
  const addLine = (line) => {
    const p = document.createElement('p')
    if (line.kind) p.className = 'is-' + line.kind
    lines.appendChild(p)
    return p
  }
  if (reduced) {
    TELEX.forEach((l) => { addLine(l).innerHTML = lineHTML(l) })
    sheet.classList.add('is-torn')
    if (dEnd === 'fade') pin.style.scale = '1'
    scene.style.opacity = '1'
    covered()
    await sleep(1400)
    await tween(450, (t) => { scene.style.opacity = String(1 - t) }, token)
    return
  }
  scene.style.opacity = '0'
  await tween(260, (t) => { scene.style.opacity = String(t) }, token)
  covered()
  cue('Teletipo · traqueteo')
  // 1 · line by line, character by character; the sheet feeds up a line at a time
  for (const line of TELEX) {
    if (token !== run) return
    const p = addLine(line)
    const caret = '<span class="caret"></span>'
    await tween(line.text.length * 5, (t) => {
      const n = Math.round(t * line.text.length)
      p.innerHTML = esc(line.text.slice(0, n)) + (t < 1 ? caret : '')
    }, token)
    p.innerHTML = lineHTML(line)
    await sleep(40)
  }
  // 2 · torn off along the platen
  await sleep(250)
  cue('Arranque del papel')
  sheet.classList.add('is-torn')
  await tween(260, (t) => { sheet.style.transform = `translateY(${-easeOut(t) * 2}rem) rotate(${-1.2 * easeOut(t)}deg)` }, token)
  if (dEnd === 'tilt') return ttyTilt(token)
  if (dEnd === 'morph') return ttyMorph(token)
  // 3 (fade, the first version) · pinned, then the board comes up behind the message
  cue('Chincheta')
  await tween(160, (t) => { pin.style.scale = String(1.4 - 0.4 * easeOut(t)) }, token)
  await sleep(500)
  await tween(500, (t) => {
    scene.style.opacity = String(1 - easeInOut(t))
    sheet.style.transform = `translateY(-2rem) rotate(-1.2deg) scale(${1 + 0.06 * t})`
  }, token)
}

/* D, ending "Mirar arriba": we look up from the desk to the wall, and the torn message goes up with us: it rises,
   shrinks into the distance and is pinned on the board, then is taken down once the room has seen it. */
async function ttyTilt(token) {
  const scene = $('.tty-scene'), board = $('.stage-board'), sheet = $('.tty__sheet'), pin = $('.tty__pin'), doc = boardDoc()
  await sleep(300)
  // lift the sheet out of the desk scene so it can travel independently of it
  const from = sheet.getBoundingClientRect()
  const float = document.createElement('div')
  float.className = 'tty__float'
  Object.assign(float.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` })
  document.body.appendChild(float)
  float.appendChild(sheet)
  sheet.style.transform = 'rotate(-1.2deg)'
  // where it lands: an open patch of felt in the upper middle of the board, in the board's settled position
  const felt = doc?.querySelector('.board')?.getBoundingClientRect() ?? { left: innerWidth * 0.1, top: innerHeight * 0.2, width: innerWidth * 0.5, height: innerHeight * 0.6 }
  const endW = Math.min(felt.width * 0.3, 15 * parseFloat(getComputedStyle(document.documentElement).fontSize))
  const s1 = endW / from.width
  const tx = felt.left + felt.width * 0.5 - (from.left + from.width / 2)
  const ty = felt.top + felt.height * 0.47 - (from.top + from.height / 2)
  board.style.transform = 'translateY(-38%)'
  cue('Papel · sube')
  await tween(1050, (t) => {
    const e = easeInOut(t)
    // the desk drops out the bottom while the wall comes down: the camera tilts up
    scene.style.transform = `translateY(${e * 105}vh)`
    board.style.transform = `translateY(${-38 * (1 - e)}%) scale(${1 + 0.04 * (1 - e)})`
    // the message rises ahead of the camera and recedes onto the wall
    const lift = easeOut(t)
    float.style.transform = `translate(${tx * e}px, ${ty * lift}px) scale(${1 + (s1 - 1) * e})`
    sheet.style.transform = `rotate(${-1.2 + 3.2 * e}deg)`
  }, token)
  // (the desk stays below the frame; reset() puts it back for the next run)
  // pressed onto the felt and pinned
  cue('Chincheta')
  await tween(170, (t) => {
    pin.style.scale = String(1.5 - 0.5 * easeOut(t))
    sheet.style.boxShadow = `0 ${1 - 0.6 * t}rem ${2.2 - 1.2 * t}rem rgb(0 0 0 / 0.55)`
  }, token)
  await sleep(900)
  // taken down: the board is what stays
  await tween(380, (t) => { float.style.opacity = String(1 - t) }, token)
}

/* D, ending "Al encabezado": the values the telex printed lift off the paper and become the board's header. */
async function ttyMorph(token) {
  const scene = $('.tty-scene'), sheet = $('.tty__sheet'), doc = boardDoc()
  const vals = [...document.querySelectorAll('.tty__val')]
  const pairs = vals.map((v) => ({ v, target: doc?.querySelector(HEADER_TARGETS[v.dataset.key]) })).filter((p) => p.target)
  pairs.forEach(({ target }) => (target.style.opacity = '0'))
  // the values light up on the paper: these are the ones that matter
  await tween(220, (t) => { vals.forEach((v) => (v.style.boxShadow = `inset 0 -0.15em 0 rgb(163 34 27 / ${0.8 * t})`)) }, token)
  await sleep(250)
  // clones float over everything, from where the values were printed
  // Each flyer is set in the header's own type at the header's size, then scaled down to sit exactly on the printed
  // value; as it lifts, the typewriter face crossfades into the header face, and the scale runs back to 1 on arrival.
  const flyers = pairs.map(({ v, target }) => {
    const from = v.getBoundingClientRect(), to = target.getBoundingClientRect()
    const vs = getComputedStyle(v), ts = getComputedStyle(target)
    const el = document.createElement('span')
    el.className = 'tty__flyer'
    el.style.left = `${from.left}px`
    el.style.top = `${from.top + from.height / 2}px`
    el.style.fontSize = ts.fontSize
    el.innerHTML = `<i class="tty__flyer-a"></i><i class="tty__flyer-b"></i>`
    const [fa, fb] = el.children
    fa.textContent = v.textContent
    fa.style.fontFamily = vs.fontFamily
    fa.style.fontWeight = vs.fontWeight
    fb.textContent = target.textContent
    fb.style.fontFamily = ts.fontFamily
    fb.style.fontWeight = ts.fontWeight
    fb.style.letterSpacing = ts.letterSpacing
    document.body.appendChild(el)
    const s0 = parseFloat(vs.fontSize) / parseFloat(ts.fontSize)
    v.style.visibility = 'hidden'
    return { el, fa, fb, from, to, s0 }
  })
  cue('Papel · fuera')
  // the room fades in behind; the paper and machine drop away; the values cross to the header
  await tween(900, (t) => {
    const e = easeInOut(t)
    scene.style.background = `rgb(11 11 11 / ${1 - easeOut(Math.min(1, t * 1.6))})`
    $('.tty').style.transform = `translateY(${e * 70}vh)`
    $('.tty').style.opacity = String(1 - Math.min(1, t * 1.4))
    flyers.forEach(({ el, fa, fb, from, to, s0 }, i) => {
      const k = easeInOut(clamp01((t - i * 0.06) / (1 - 0.12)))
      const dx = (to.left - from.left) * k
      const dy = (to.top + to.height / 2 - from.top - from.height / 2) * k
      el.style.transform = `translate(${dx}px, ${dy}px) translateY(-50%) scale(${s0 + (1 - s0) * k})`
      const swap = clamp01((k - 0.08) / 0.3)
      fa.style.opacity = String(1 - swap)
      fb.style.opacity = String(swap)
      el.style.color = k < 0.08 ? '#1d160c' : 'var(--c-brass)'
      el.style.opacity = String(1 - clamp01((k - 0.85) / 0.15))
    })
    pairs.forEach(({ target }, i) => {
      const k = clamp01((t - i * 0.06) / (1 - 0.12))
      target.style.opacity = String(clamp01((k - 0.7) / 0.3))
    })
  }, token)
  flyers.forEach(({ el }) => el.remove())
  pairs.forEach(({ target }) => (target.style.opacity = ''))
  scene.style.background = ''
  $('.tty').style.transform = ''
  $('.tty').style.opacity = ''
}

/* ---------- E · Taquilla de pruebas ---------- */
function sizeLocker() {
  const vw = innerWidth, vh = innerHeight
  const h = Math.min(vh * 0.86, (vw * 0.86) / 0.62)
  const w = h * 0.62
  const scene = $('.locker-scene')
  scene.style.setProperty('--lw', `${w}px`)
  scene.style.setProperty('--lh', `${h}px`)
  return { w, h, vw, vh }
}

function buildDial() {
  const face = $('.locker__face')
  let svg = '<circle r="49" fill="#141516" stroke="#5a5c61" stroke-width="1.2"/><circle r="40" fill="none" stroke="#2a2b2e" stroke-width="0.6"/>'
  for (let i = 0; i < 50; i++) {
    const a = (i / 50) * 2 * Math.PI, long = i % 5 === 0
    const r1 = long ? 40 : 43, r2 = 47
    svg += `<line x1="${Math.sin(a) * r1}" y1="${-Math.cos(a) * r1}" x2="${Math.sin(a) * r2}" y2="${-Math.cos(a) * r2}" stroke="${long ? '#d4d4d4' : '#6b6b6b'}" stroke-width="${long ? 1.2 : 0.6}"/>`
  }
  for (let d = 0; d < 10; d++) {
    const a = (d / 10) * 2 * Math.PI
    svg += `<text x="${Math.sin(a) * 32}" y="${-Math.cos(a) * 32}" fill="#d4d4d4" font-family="JetBrains Mono, monospace" font-weight="700" font-size="8" text-anchor="middle" dominant-baseline="central" transform="rotate(${d * 36} ${Math.sin(a) * 32} ${-Math.cos(a) * 32})">${d}</text>`
  }
  face.innerHTML = svg
  face.style.transform = 'rotate(0deg)'
  $('.locker__code').innerHTML = '<span>·</span>'.repeat(8)
}

async function locker(token) {
  const scene = $('.locker-scene'), wall = $('.locker-wall'), door = $('.locker'), face = $('.locker__face'), handle = $('.locker__handle i'), board = $('.stage-board')
  const bolts = [...document.querySelectorAll('.locker__bolt')], slots = [...document.querySelectorAll('.locker__code span')]
  const { w, h, vw, vh } = sizeLocker()
  if (reduced) {
    slots.forEach((s, i) => { s.textContent = CODE[i]; s.classList.add('is-set') })
    scene.style.opacity = '1'
    covered()
    await sleep(600)
    cue('Cerrojos · clonc')
    await tween(450, (t) => { scene.style.opacity = String(1 - t) }, token)
    return
  }
  board.style.transform = 'scale(0.9)'
  scene.style.opacity = '0'
  await tween(300, (t) => { scene.style.opacity = String(t) }, token)
  covered()
  // 1 · the code is dialled: each digit turns to the mark, alternating direction like a real combination lock
  cue('Dial · clic ×8')
  let angle = 0
  for (let i = 0; i < CODE.length; i++) {
    if (token !== run) return
    const d = Number(CODE[i])
    let target = -d * 36
    const dir = i % 2 === 0 ? 1 : -1 // right, then left...
    while (dir > 0 ? target <= angle : target >= angle) target += dir * 360
    if (Math.abs(target - angle) > 360) target -= dir * 360
    const from = angle
    await tween(150, (t) => { face.style.transform = `rotate(${from + (target - from) * easeOut(t)}deg)` }, token)
    angle = target
    slots[i].textContent = CODE[i]
    slots[i].classList.add('is-set')
    await sleep(25)
  }
  // 2 · handle down, bolts back
  await sleep(120)
  cue('Cerrojos · clonc')
  await tween(180, (t) => { handle.style.transform = `rotate(${-90 * easeOut(t)}deg)` }, token)
  await tween(200, (t) => { bolts.forEach((b) => (b.style.transform = `translateX(${-easeOut(t) * 60}%)`)) }, token)
  // 3 · the steel door swings out toward us, and we step into the locker room
  cue('Bisagra · metal')
  const swing = tween(850, (t) => {
    const e = easeInOut(t)
    door.style.transform = `rotateY(${e * 110}deg)`
    door.style.setProperty('--shade', String(e * 0.5))
  }, token)
  await sleep(380)
  const s = Math.max(vw / w, vh / h) * 1.25
  await tween(1050, (t) => {
    const e = easeInOut(t)
    wall.style.transform = `scale(${1 + (s - 1) * e})`
    scene.style.opacity = String(t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2)
    board.style.transform = `scale(${0.9 + 0.1 * e})`
  }, token)
  await swing
}

/* ---------- F · Montando el tablero ---------- */
function boardDoc() {
  try { return $('.stage-board').contentDocument } catch { return null }
}
function boardPieces() {
  const doc = boardDoc()
  if (!doc) return []
  return [...doc.querySelectorAll('.wall-head, .ftabs, .notebook, .board .polaroid, .board .postit, .phone')]
}

async function assemble(token) {
  const doc = boardDoc()
  if (!doc) return
  const q = (s) => [...doc.querySelectorAll(s)]
  const head = q('.wall-head, .ftabs'), book = q('.notebook'), prints = q('.board .polaroid'), notes = q('.board .postit'), phone = q('.phone')
  const all = [...head, ...book, ...prints, ...notes, ...phone]
  all.forEach((el) => (el.style.opacity = '0'))
  if (reduced) {
    await sleep(250)
    await Promise.all(all.map((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, fill: 'forwards' }).finished))
    all.forEach((el) => (el.style.opacity = ''))
    return
  }
  const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
  const land = (el, frames, delay, duration) => el.animate(frames, { duration, delay, easing: ease, fill: 'backwards' }).finished.then(() => (el.style.opacity = ''))
  // the empty felt for a beat (the join card has just gone)
  await sleep(320)
  if (token !== run) return
  const jobs = []
  // 1 · the header and tabs settle in
  head.forEach((el) => { el.style.opacity = ''; jobs.push(land(el, [{ opacity: 0, translate: '0 -0.6rem' }, { opacity: 1, translate: '0 0' }], 0, 300)) })
  // 2 · the notebook slides in from the right
  cue('Cuaderno · desliza')
  book.forEach((el) => { el.style.opacity = ''; jobs.push(land(el, [{ opacity: 0, translate: '40% 0', rotate: '3deg' }, { opacity: 1, translate: '0 0', rotate: '0deg' }], 80, 520)) })
  // 3 · the polaroids are dropped onto their pins, one by one
  setTimeout(() => token === run && cue('Chinchetas ×9'), 260)
  prints.forEach((el, i) => { el.style.opacity = ''; jobs.push(land(el, [{ opacity: 0, translate: '0 -1.4rem', scale: 1.18 }, { opacity: 1, translate: '0 0.08rem', scale: 0.99, offset: 0.75 }, { opacity: 1, translate: '0 0', scale: 1 }], 260 + i * 85, 420)) })
  // 4 · the post-its are slapped on
  const t4 = 260 + prints.length * 85 + 120
  setTimeout(() => token === run && cue('Post-its · plaf ×4'), t4)
  notes.forEach((el, i) => { el.style.opacity = ''; jobs.push(land(el, [{ opacity: 0, scale: 1.25 }, { opacity: 1, scale: 0.97, offset: 0.7 }, { opacity: 1, scale: 1 }], t4 + i * 110, 300)) })
  // 5 · last, the case phone peeks up in the notebook column
  phone.forEach((el) => { el.style.opacity = ''; jobs.push(land(el, [{ opacity: 0, translate: '0 30%' }, { opacity: 1, translate: '0 0' }], t4 + notes.length * 110 + 80, 500)) })
  await Promise.all(jobs)
}

/* ---------- G · Espejo ---------- */
async function mirror(token) {
  const scene = $('.mirror-scene'), dark = $('.mirror__dark'), reflect = $('.mirror__reflect'), sheen = $('.mirror__sheen'), frame = $('.mirror__frame')
  // The reflection is the join card itself, mirrored: the screen we were looking at has become the glass.
  reflect.innerHTML = ''
  const card = $('.join__card').cloneNode(true)
  reflect.appendChild(card)
  if (reduced) {
    scene.style.opacity = '1'
    covered()
    await sleep(500)
    cue('Fluorescente')
    await tween(500, (t) => { scene.style.opacity = String(1 - t) }, token)
    return
  }
  scene.style.opacity = '0'
  await tween(320, (t) => { scene.style.opacity = String(t) }, token)
  covered()
  await sleep(450)
  // 1 · a light goes on in the observation room: one stutter of the tube, then it holds
  cue('Interruptor · fluorescente')
  await tween(70, (t) => { dark.style.opacity = String(1 - 0.35 * t) }, token)
  await tween(90, (t) => { dark.style.opacity = String(0.65 + 0.25 * t) }, token)
  await sleep(60)
  // 2 · the glass clears: the room shows through, our reflection goes
  await tween(900, (t) => {
    const e = easeOut(t)
    dark.style.opacity = String(0.9 * (1 - e))
    reflect.style.opacity = String(0.22 * (1 - Math.min(1, t * 1.6)))
    sheen.style.opacity = String(1 - 0.5 * e)
  }, token)
  // 3 · we lean in: the frame slides past the edges
  await tween(420, (t) => {
    const e = easeInOut(t)
    frame.style.transform = `scale(${1 + 0.12 * e})`
    scene.style.opacity = String(1 - e)
  }, token)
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
  if (variant === 'f') covered() // F's scene is the board itself: the card fades off it
  const moments = { a: lights, b: door, c: blinds, d: teletype, e: locker, f: assemble, g: mirror }
  await moments[variant](token)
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
  document.querySelectorAll('.mock__seg button[data-v]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === variant)))
  document.querySelectorAll('.mock__seg button[data-end]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.end === dEnd)))
  body.dataset.variant = variant
  $('#rm').checked = reduced
}
document.querySelectorAll('.mock__seg button[data-v]').forEach((b) => b.addEventListener('click', () => { variant = b.dataset.v; syncControls(); play() }))
document.querySelectorAll('.mock__seg button[data-end]').forEach((b) => b.addEventListener('click', () => { dEnd = b.dataset.end; syncControls(); play() }))
$('#play').addEventListener('click', play)
$('#rm').addEventListener('change', (e) => { reduced = e.target.checked; play() })
addEventListener('resize', () => { if (body.dataset.phase === 'join') sizeDoor() })

syncControls()
body.dataset.variant = variant
if (params.get('at') === 'end') { reset(); finish() } else play()
