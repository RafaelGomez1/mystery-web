/* Tape moments (mockup). Three choreographies over one tape kit: torn open (stage unlocked), peeled off (solution
   revealed, 30 s on screen), wrapped round the scene (accusation begins). The tape sound is synthesized here the way
   src/display/sound.ts makes every cue: Web Audio noise and tones, no files. */

const $ = (s, r = document) => r.querySelector(s)
const body = document.body
const moment = $('#moment')
const stage = $('#stage')
const dim = $('.moment__dim')
const announce = $('#announce')
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const SNAP = 'cubic-bezier(0.25, 1.45, 0.45, 1)'
const reduced = () => body.dataset.reduced === 'on' || matchMedia('(prefers-reduced-motion: reduce)').matches

let job = new AbortController()
const sleep = (ms, signal) => new Promise((res) => { const t = setTimeout(res, ms); signal.addEventListener('abort', () => { clearTimeout(t); res() }, { once: true }) })
const play = (el, kf, opts, signal) => { if (!signal.aborted) el.animate(kf, { easing: EASE, fill: 'both', ...opts }); return sleep(opts.duration + (opts.delay ?? 0), signal) }
function frames(ms, signal, fn) {
  return new Promise((res) => {
    const start = performance.now()
    const tick = (now) => {
      if (signal.aborted) return res()
      const t = Math.min(1, (now - start) / ms)
      fn(t)
      t < 1 ? requestAnimationFrame(tick) : res()
    }
    requestAnimationFrame(tick)
  })
}

/* ---------- sound: the `tape` cue family ---------- */
let ctx
function audio() {
  if (body.dataset.sound !== 'on') return null
  ctx ??= new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}
function noise(c, at, len, level, freq, q = 0.8, type = 'bandpass') {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * (len + 0.05)), c.sampleRate)
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource(); src.buffer = buf
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + Math.min(0.008, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  src.connect(f).connect(g).connect(c.destination); src.start(at); src.stop(at + len + 0.05)
  return f
}
function tone(c, at, from, to, len, level, type = 'sine') {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len)
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(c.destination); o.start(at); o.stop(at + len + 0.02)
}
/* adhesive letting go: many tiny clicks, thicker in the middle */
function crackle(c, at, len, count, level, freq) {
  for (let i = 0; i < count; i++) {
    const p = i / count
    noise(c, at + len * (p + (Math.random() - 0.5) / count), 0.008 + Math.random() * 0.014, level * (0.4 + 0.6 * Math.sin(p * Math.PI)) * (0.5 + Math.random() * 0.5), freq * (0.8 + Math.random() * 0.5), 1.6)
  }
}
const TAPE = {
  stretch: () => { const c = audio(); if (!c) return; const t = c.currentTime; const f = noise(c, t, 0.32, 0.18, 900, 1.2); f.frequency.exponentialRampToValueAtTime(2600, t + 0.3); tone(c, t + 0.04, 340, 560, 0.22, 0.06, 'triangle') },
  rip: () => { const c = audio(); if (!c) return; const t = c.currentTime; crackle(c, t, 0.26, 26, 0.55, 3200); noise(c, t, 0.24, 0.3, 1700, 0.7) },
  peel: (ms) => { const c = audio(); if (!c) return; const t = c.currentTime; crackle(c, t, ms / 1000, Math.round(ms / 14), 0.32, 3800); noise(c, t, ms / 1000, 0.05, 5000, 0.5, 'highpass') },
  slap: () => { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, t, 150, 80, 0.13, 0.55); noise(c, t, 0.06, 0.4, 1400, 0.6, 'lowpass'); crackle(c, t + 0.01, 0.05, 5, 0.2, 3000) },
  thud: () => { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, t, 110, 48, 0.34, 0.9); noise(c, t, 0.12, 0.55, 900, 0.6, 'lowpass'); crackle(c, t + 0.02, 0.09, 8, 0.25, 2800) },
}

/* ---------- tape parts ---------- */
function tape(text, cls = '', h) {
  const el = document.createElement('div')
  el.className = `tape ${cls}`
  if (h) el.style.setProperty('--h', h)
  if (text) el.innerHTML = `<div class="tape__track">${Array.from({ length: 14 }, () => `<span>${text}</span>`).join('')}</div>`
  return el
}
/* a jagged tear across the strip near x% (polygon points down the tear line) */
function tearLine(x) {
  const pts = []
  for (let i = 0; i <= 8; i++) pts.push([x + (i % 2 ? 1.1 : -1.1) + Math.sin(i * 2.3) * 0.5, (i / 8) * 100])
  return pts
}
const poly = (pts) => `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(', ')})`

function begin() {
  job.abort(); job = new AbortController()
  for (const a of document.getAnimations()) a.cancel()
  stage.innerHTML = ''
  moment.classList.add('is-on')
  return job.signal
}
function end() { moment.classList.remove('is-on'); stage.innerHTML = '' }
function setView(v) {
  body.dataset.view = v
  document.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === v)))
}

/* ---------- 1. stage unlocked: a barrier pulled taut, then torn open ---------- */
async function unlock() {
  const s = begin()
  announce.textContent = 'Etapa 3 de 3 desbloqueada: The Accusation'
  const wrap = document.createElement('div')
  wrap.style.cssText = 'position:absolute;inset:0;rotate:-4deg'
  const line = tearLine(50)
  const left = tape('Paso restringido', '', '4.2rem')
  const right = tape('Paso restringido', '', '4.2rem')
  for (const t of [left, right]) { t.style.top = '50%'; t.style.marginTop = '-2.1rem' }
  left.style.clipPath = poly([[0, 0], ...line, [0, 100]])
  right.style.clipPath = poly([[100, 0], ...line, [100, 100]])
  left.style.transformOrigin = '0% 50%'; right.style.transformOrigin = '100% 50%'
  const reveal = document.createElement('div')
  reveal.className = 'reveal'
  reveal.innerHTML = '<p class="reveal__num">Etapa <b>03</b></p><h2 class="reveal__title">The Accusation</h2><p class="reveal__meta">de 3 · nuevas evidencias</p>'
  stage.append(reveal, wrap); wrap.append(left, right)

  if (reduced()) {
    // the tape is already torn and hanging at the sides; the reveal fades in
    left.style.transform = 'translateX(-14%) rotate(9deg)'; right.style.transform = 'translateX(14%) rotate(-9deg)'
    await Promise.all([play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s), play(reveal, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s), play(wrap, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s)])
    await sleep(2200, s)
  } else {
    play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }, s)
    // pulled across from the left, snapping taut with a little overshoot
    TAPE.stretch()
    await play(wrap, [{ translate: '-120% 0' }, { translate: '0 0' }], { duration: 520, easing: SNAP }, s)
    // it hums under tension
    await play(wrap, [{ translate: '0 0' }, { translate: '0 -0.18rem' }, { translate: '0 0.14rem' }, { translate: '0 -0.06rem' }, { translate: '0 0' }], { duration: 300, easing: 'linear' }, s)
    // torn at the middle: both halves recoil and fall from their anchors, the stage shows through the gap
    TAPE.rip()
    play(left, [{ transform: 'translateX(0) rotate(0)' }, { transform: 'translateX(-16%) rotate(11deg)', offset: 0.55 }, { transform: 'translateX(-15%) rotate(9deg)' }], { duration: 760, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }, s)
    play(right, [{ transform: 'translateX(0) rotate(0)' }, { transform: 'translateX(16%) rotate(-11deg)', offset: 0.55 }, { transform: 'translateX(15%) rotate(-9deg)' }], { duration: 760, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }, s)
    play(reveal, [{ opacity: 0, clipPath: 'inset(48% 50% 48% 50%)', scale: '0.96' }, { opacity: 1, clipPath: 'inset(-10% -10% -10% -10%)', scale: '1' }], { duration: 620, delay: 60 }, s)
    await sleep(1900, s)
  }
  // the wall moves on to the new stage's evidences, as it does today
  setStage(3)
  setView('evidences')
  await play(moment, [{ opacity: 1 }, { opacity: 0 }], { duration: 320 }, s)
  if (!s.aborted) { end(); moment.getAnimations().forEach((a) => a.cancel()) }
}

/* ---------- 2. solution revealed: the sheet arrives sealed, the two strips are peeled off ---------- */
const WALK = {
  short: ['El registro de la cabina marca una llamada a las 3:12 al número de la casa.'],
  typical: [
    'La llamada entró a las 3:12, y el último tren llegó a las 3:15: quien llamó ya estaba en la estación antes que el tren.',
    'El revisor no vio a nadie en el andén, pero la cabina queda detrás de la taquilla, fuera de su vista.',
    'La página que falta del registro de billetes es la de las 3:00 a las 3:30: alguien quiso borrar quién compró un billete esa noche.',
  ],
  long: [
    'La llamada entró a las 3:12, y el último tren llegó a las 3:15: quien llamó ya estaba en la estación antes que el tren, no bajó de él.',
    'El revisor no vio a nadie en el andén, pero la cabina queda detrás de la taquilla, fuera de su vista. Desde el andén solo se ve su puerta, y estaba cerrada.',
    'La página que falta del registro de billetes es la de las 3:00 a las 3:30: alguien quiso borrar quién compró un billete esa noche. El sello de la taquilla aparece en la funda del paraguas mojado.',
    'Las monedas del cajetín de la cabina son de la misma tirada que las del monedero de la cocina: la llamada se pagó con el dinero de la casa.',
    'Por eso el teléfono no fue el del vestíbulo, como todos supusieron: fue la cabina de la estación, y quien llamó volvió a la casa a pie antes del amanecer.',
  ],
}
const SOLUTION_MS = 30_000

async function solution() {
  const s = begin()
  const paras = WALK[body.dataset.walk] ?? WALK.typical
  const chars = paras.join(' ').length
  announce.textContent = 'Solución revelada: desde la cabina de la estación. ' + paras.join(' ')
  const wrap = document.createElement('div')
  wrap.className = 'sol'
  wrap.innerHTML = `
    <article class="sol__sheet" role="document">
      <header class="sol__head"><p class="sol__label">Solución · Etapa 2 de 3</p><p class="sol__q">¿Desde qué teléfono se hizo la llamada?</p></header>
      <div class="sol__body" style="display:grid;gap:var(--s-5)">
        <p class="sol__answer">Desde la cabina de la estación</p>
        <section class="sol__how"><h3>Cómo se llega</h3><div class="sol__walk" data-size="${chars > 700 ? 'sm' : 'md'}" data-cols="${chars > 380 ? 2 : 1}">${paras.map((p) => `<p>${p}</p>`).join('')}</div></section>
      </div>
      <footer class="sol__foot"><span></span><button type="button" class="btn sol__close">Cerrar · OK</button></footer>
      <span class="sol__timer" aria-hidden="true"></span>
    </article>`
  stage.append(wrap)
  const sheet = $('.sol__sheet', wrap)
  const a = tape('Confidencial · No abrir', 'tape--a')
  const b = tape('Confidencial · No abrir', 'tape--b')
  wrap.append(a, b)
  $('.sol__close', wrap).addEventListener('click', () => close(s), { once: true })
  addEventListener('keydown', function esc(e) { if (e.key === 'Escape' || e.key === 'Enter') { removeEventListener('keydown', esc); close(s) } })
  const parts = [...wrap.querySelectorAll('.sol__body > *, .sol__walk p')]
  $('.sol__close', wrap).focus({ preventScroll: true })

  if (reduced()) {
    a.remove(); b.remove()
    parts.forEach((p) => (p.style.opacity = 1))
    await Promise.all([play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s), play(sheet, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s)])
  } else {
    play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }, s)
    // the sealed sheet is slapped up on the wall, strips first
    TAPE.slap()
    play(sheet, [{ opacity: 0, translate: '0 -3%', scale: '1.03' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: 420 }, s)
    play(a, [{ opacity: 0, scale: '1.08' }, { opacity: 1, scale: '1' }], { duration: 260, delay: 80, easing: SNAP }, s)
    await play(b, [{ opacity: 0, scale: '1.08' }, { opacity: 1, scale: '1' }], { duration: 260, delay: 200, easing: SNAP }, s)
    await sleep(380, s)
    // each strip is peeled off from one end; the curl rides the peel front and the strip lifts away
    await peel(a, 'ltr', 640, s)
    await peel(b, 'rtl', 600, s)
    // then the solution, then the walkthrough paragraphs in reading order
    parts.forEach((p, i) => play(p, [{ opacity: 0, translate: '0 0.6rem' }, { opacity: 1, translate: '0 0' }], { duration: 480, delay: i * 140 }, s))
  }
  // 30 s on screen, shown by the bar running down; OK, Esc or the button closes it sooner
  play($('.sol__timer', wrap), [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: SOLUTION_MS, easing: 'linear' }, s)
  await sleep(SOLUTION_MS, s)
  if (!s.aborted) close(s)
}
async function close(s) {
  if (s.aborted) return
  await play(moment, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }, s)
  if (!s.aborted) { end(); moment.getAnimations().forEach((a) => a.cancel()); job.abort() }
}
async function peel(strip, dir, ms, s) {
  const curl = document.createElement('i'); curl.className = 'tape__curl'; strip.append(curl)
  if (dir === 'rtl') { curl.style.transform = 'translateX(0) scaleX(-1)' }
  curl.style.opacity = 1
  TAPE.peel(ms)
  await frames(ms, s, (t) => {
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    const p = e * 100
    strip.style.clipPath = dir === 'ltr' ? `inset(-30% 0 -30% ${p}%)` : `inset(-30% ${p}% -30% 0)`
    curl.style.left = dir === 'ltr' ? `${p}%` : `calc(${100 - p}% - 3.4rem)`
    curl.style.scale = `1 ${1 + Math.sin(t * Math.PI) * 0.25}`
  })
  strip.remove()
}

/* ---------- 3. accusation begins: the scene is taped off, one wide strip says it, two strips stay ---------- */
const STRIPS = [
  { y: 16, r: -7, from: 'left' }, { y: 78, r: 5, from: 'right' }, { y: 34, r: 11, from: 'left' },
  { y: 66, r: -10, from: 'right' }, { y: 6, r: 3, from: 'right' }, { y: 92, r: -4, from: 'left' },
]
async function accusation() {
  const s = begin()
  announce.textContent = 'Empieza la acusación. ¿Quién fue? Quedan 3 intentos.'
  const wrap = document.createElement('div')
  wrap.className = 'seal'
  stage.append(wrap)
  const strips = STRIPS.map((d) => { const t = tape('Escena del crimen · No pasar'); t.style.top = `${d.y}%`; t.style.rotate = `${d.r}deg`; wrap.append(t); return t })
  const hero = tape('', 'tape--hero')
  hero.innerHTML = '<div class="tape__hero"><strong>¿Quién fue?</strong><small>Empieza la acusación · 3 intentos</small></div>'
  wrap.append(hero)

  if (reduced()) {
    await Promise.all([play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s), play(wrap, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s)])
    await sleep(2200, s)
  } else {
    play(dim, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 300 }, s)
    strips.forEach((t) => (t.style.opacity = 0))
    hero.style.opacity = 0
    // six strips slap across, alternating sides, each a beat after the last
    for (const [i, t] of strips.entries()) {
      const from = STRIPS[i].from === 'left' ? '-120%' : '120%'
      setTimeout(() => !s.aborted && TAPE.slap(), i * 150 + 120)
      play(t, [{ opacity: 1, translate: `${from} 0` }, { opacity: 1, translate: '0 0' }], { duration: 230, delay: i * 150, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }, s)
    }
    await sleep(STRIPS.length * 150 + 160, s)
    // the wide strip lands last, hard: the room shakes once
    play(dim, [{ opacity: 0.85 }, { opacity: 1 }], { duration: 200 }, s)
    TAPE.thud()
    $('#wall').classList.remove('shake'); void $('#wall').offsetWidth; $('#wall').classList.add('shake')
    await play(hero, [{ opacity: 1, scale: '1.35', rotate: '-2deg' }, { opacity: 1, scale: '1', rotate: '-1.2deg' }], { duration: 300, easing: 'cubic-bezier(0.55, 0, 0.6, 1.3)' }, s)
    await sleep(1500, s)
    // the strips come down the way they went up; the suspects are behind them
    strips.forEach((t, i) => play(t, [{ translate: '0 0', opacity: 1 }, { translate: `${STRIPS[i].from === 'left' ? '-120%' : '120%'} 0`, opacity: 1 }], { duration: 260, delay: i * 40, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }, s))
  }
  setStage(3)
  setView('accusation')
  showResidue(!reduced())
  await play(moment, [{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: reduced() ? 0 : 160 }, s)
  if (!s.aborted) { end(); moment.getAnimations().forEach((a) => a.cancel()) }
}
function showResidue(animate) {
  const r = $('#residue')
  r.hidden = false
  r.innerHTML = ''
  const top = tape('Escena del crimen · No pasar', 'tape--top')
  const bottom = tape('Escena del crimen · No pasar', 'tape--bottom')
  r.append(top, bottom)
  if (animate) {
    top.animate([{ translate: '-110% 0' }, { translate: '0 0' }], { duration: 420, delay: 360, easing: EASE, fill: 'both' })
    bottom.animate([{ translate: '110% 0' }, { translate: '0 0' }], { duration: 420, delay: 440, easing: EASE, fill: 'both' })
  }
}

/* ---------- mockup plumbing ---------- */
function setStage(n) {
  if (n === 3) {
    $('#stage-tag').textContent = 'Etapa 3 de 3'
    $('#stage-title').textContent = 'The Accusation'
    $('#stage-q').textContent = '¿Quién fue?'
  } else {
    $('#stage-tag').textContent = 'Etapa 2 de 3'
    $('#stage-title').textContent = 'La llamada de madrugada'
    $('#stage-q').textContent = '¿Desde qué teléfono se hizo la llamada?'
  }
}
function reset() {
  job.abort(); for (const a of document.getAnimations()) a.cancel()
  end(); setStage(2); setView('board'); $('#residue').hidden = true
}
const ACTIONS = { unlock, solution, accusation }
document.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.play !== 'accusation') { $('#residue').hidden = true; setView('board'); setStage(2) }
  ACTIONS[b.dataset.play]()
}))
$('#reset').addEventListener('click', reset)

const tilts = [-1.5, 1, -0.5, 1.5, -1, 1, -1.5, 0.5, -1]
const grid = $('#grid')
grid.style.setProperty('--cols', Math.ceil(CAST.length / 2))
grid.innerHTML = CAST.map((c, i) => `<div class="cell"><figure class="polaroid" style="margin:0;--r:${tilts[i]}deg"><img data-portrait="${c.id}" alt=""><figcaption>${c.name}</figcaption></figure></div>`).join('')
fillPortraits(document)
setView('board')
// deep links for screenshots: cinta.html#solution etc.
if (location.hash.slice(1) in ACTIONS) setTimeout(() => ACTIONS[location.hash.slice(1)](), 300)
