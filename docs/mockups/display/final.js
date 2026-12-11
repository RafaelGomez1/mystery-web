/* Case finale (mockup). Two choreographies over the accusation board, then the "Así fue" report types itself out.
   Solved: the culprit's print lifts to the centre, red string snaps to it from every edge, the brass "Culpable"
   stamp lands, the barrier tape is pulled off the board. Unsolved: the third "Inocente" lands, the lamp flickers out,
   one spotlight comes up on the true culprit, a worn "Culpable" stamp. Sound is synthesized like src/display/sound.ts. */

const $ = (s, r = document) => r.querySelector(s)
const body = document.body
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const SNAP = 'cubic-bezier(0.25, 1.45, 0.45, 1)'
const THROW = 'cubic-bezier(0.5, 0, 0.75, 0)'
const STAMP = 'cubic-bezier(0.2, 0.9, 0.3, 1.15)'
const reduced = () => body.dataset.reduced === 'on' || matchMedia('(prefers-reduced-motion: reduce)').matches

let job = new AbortController()
const sleep = (ms, signal) => new Promise((res) => { const t = setTimeout(res, ms); signal.addEventListener('abort', () => { clearTimeout(t); res() }, { once: true }) })
const anim = (el, kf, opts, signal) => { if (signal.aborted) return Promise.resolve(); const a = el.animate(kf, { easing: EASE, fill: 'both', ...opts }); signal.addEventListener('abort', () => a.cancel(), { once: true }); return sleep(opts.duration + (opts.delay ?? 0), signal) }

/* ---------- case data (synthetic) ---------- */
const CULPRIT = 'clara'
const BEFORE = ['bob', 'desmond']
const LAST = 'felix'
const WALK = {
  short: ['Clara Finch hizo la llamada de las 3:12 desde la cabina del andén 4 para tener coartada: a esa hora ya estaba en la estación, no en casa.'],
  typical: [
    'La llamada de las 3:12 no se hizo desde casa de Clara Finch, como ella dijo, sino desde la cabina del andén 4: el único número de la estación que empieza por 91.',
    'Esa noche el revisor no estaba de servicio. Nadie más podía tocar la validadora, y aun así el billete de Elvira se validó a las 2:58. Lo validó Clara, con el abono que había cogido del abrigo de Elvira.',
    'El barro de sus botas es del camino de la cantera, el único que lleva al andén sin pasar por la taquilla. Por eso nadie la vio entrar.',
    'Cuando el tren llegó vacío, Clara ya había vuelto a casa. La página arrancada del registro era la de su propia entrada.',
  ],
  long: [
    'La llamada de las 3:12 no se hizo desde casa de Clara Finch, como ella declaró, sino desde la cabina del andén 4. El registro de la centralita lo confirma: es el único número de la estación que empieza por 91, y la llamada duró apenas once segundos, lo justo para dar el aviso y colgar.',
    'Esa noche el revisor no estaba de servicio: su turno se había cambiado a última hora, y el cuadrante de la taquilla lo demuestra. Nadie más podía tocar la validadora y, aun así, el billete de Elvira se validó a las 2:58.',
    'Lo validó Clara, con el abono que había sacado del abrigo de Elvira durante la cena. La segunda llave encontrada en ese abrigo es la del cuarto del jefe de estación, donde se guardan los abonos de los empleados.',
    'El barro de sus botas es arcilla roja del camino de la cantera, el único acceso al andén que no pasa por delante de la taquilla. Por eso Bob Harlow, que estuvo allí toda la noche, juró no haber visto a nadie.',
    'Desmond Hale mintió sobre la hora a la que salió del bar, pero por otra razón: no quería que su mujer supiera dónde había estado. Su coartada se sostiene con el ticket del taxi.',
    'La página arrancada del registro de entradas era la de las 2:40, la única en la que aparecía el nombre de Clara.',
    'Cuando el tren llegó vacío a las 3:15, Clara ya volvía a casa por la cantera. Llamó desde la cabina para que la policía encontrara el andén antes de que ella apareciera en ninguna parte.',
    'El motivo estaba en la carta de Elvira: iba a contarle a la compañía lo de los abonos falsos, y Clara era quien los vendía.',
  ],
  none: [],
}

/* ---------- sound ---------- */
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
function tone(c, at, from, to, len, level, type = 'sine', cutoff) {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len)
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  let node = o
  if (cutoff) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; node = o.connect(f) }
  node.connect(g).connect(c.destination); o.start(at); o.stop(at + len + 0.02)
}
const SFX = {
  lift: () => { const c = audio(); if (!c) return; const t = c.currentTime; const f = noise(c, t, 0.5, 0.12, 400, 0.7, 'lowpass'); f.frequency.exponentialRampToValueAtTime(1800, t + 0.45) },
  twang: (i) => { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, t, 196 * (1 + i * 0.06), 190 * (1 + i * 0.06), 0.45, 0.08, 'triangle'); noise(c, t, 0.03, 0.15, 2400, 1.4) },
  thud: () => { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, t, 110, 48, 0.34, 0.9); noise(c, t, 0.12, 0.55, 900, 0.6, 'lowpass') },
  /* the existing `solved` cue: a short ascending brass-like arpeggio */
  solved: () => { const c = audio(); if (!c) return; const t = c.currentTime; [392, 494, 587, 784].forEach((f, i) => tone(c, t + i * 0.12, f, f, i === 3 ? 1.3 : 0.5, 0.16, 'sawtooth', 1800)) },
  peel: (ms) => { const c = audio(); if (!c) return; const t = c.currentTime; for (let i = 0; i < ms / 14; i++) noise(c, t + (i * 14) / 1000 + Math.random() * 0.01, 0.012, 0.25 * Math.random() + 0.05, 3600, 1.6) },
  /* the existing `wrong` cue: low dull thud and a short falling tone */
  wrong: () => { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, t, 120, 55, 0.4, 0.8); tone(c, t + 0.05, 240, 150, 0.35, 0.1, 'triangle') },
  /* new: the lamp buzzing, failing, and the switch */
  flicker: () => { const c = audio(); if (!c) return; const t = c.currentTime; [0, 0.18, 0.3, 0.52].forEach((d) => tone(c, t + d, 100, 100, 0.09, 0.05, 'square', 600)); noise(c, t + 0.7, 0.04, 0.5, 3000, 0.5, 'highpass'); tone(c, t + 0.72, 70, 38, 1.6, 0.35) },
  /* a theatre light coming on: a low clunk and its hum */
  spot: () => { const c = audio(); if (!c) return; const t = c.currentTime; noise(c, t, 0.08, 0.6, 300, 0.6, 'lowpass'); tone(c, t, 60, 60, 1.4, 0.05, 'sawtooth', 220) },
  /* low sting, no fanfare */
  sting: () => { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, t, 110, 104, 1.8, 0.14, 'sawtooth', 700); tone(c, t, 116.5, 110, 1.8, 0.12, 'sawtooth', 700) },
  key: () => { const c = audio(); if (!c) return; const t = c.currentTime; noise(c, t, 0.018, 0.12 + Math.random() * 0.06, 2200 + Math.random() * 900, 2) },
}

/* ---------- board ---------- */
const grid = $('#grid'), board = $('#board'), finale = $('#finale'), residue = $('#residue')
const tilts = [-1.5, 1, -0.5, 1.5, -1, 1, -1.5, 0.5, -1]
const name = (id) => BY_ID[id].name

function tapeStrip(cls) {
  const el = document.createElement('div')
  el.className = `tape ${cls}`
  el.innerHTML = `<div class="tape__track">${Array.from({ length: 16 }, () => '<span>Escena del crimen · No pasar</span>').join('')}</div>`
  return el
}
function pips(left) {
  return `<span class="attempts" role="img" aria-label="Quedan ${left} de 3 intentos">${[0, 1, 2].map((i) => `<i${i >= left ? ' class="is-spent"' : ''}></i>`).join('')}</span>&nbsp; ${left === 1 ? 'Queda 1 intento' : `Quedan ${left} intentos`}`
}

/** The board just before the verdict: two wrong accusations stamped, one attempt left, tape on the edges. */
function preState() {
  job.abort(); job = new AbortController()
  document.querySelectorAll('.actor, .mname').forEach((n) => n.remove())
  $('#strings').innerHTML = ''
  ;['#dark', '#spot'].forEach((s) => { $(s).getAnimations().forEach((a) => a.cancel()); $(s).style.opacity = 0 })
  board.classList.remove('is-final'); finale.hidden = true
  residue.innerHTML = ''; residue.hidden = false
  residue.append(tapeStrip('tape--top'), tapeStrip('tape--bottom'))
  $('#acc-top').innerHTML = pips(1)
  grid.style.setProperty('--cols', Math.ceil(CAST.length / 2))
  grid.innerHTML = CAST.map((c, i) => `
    <div class="cell" data-id="${c.id}">
      <figure class="polaroid ${BEFORE.includes(c.id) ? 'is-out' : ''}" style="margin:0;--r:${tilts[i]}deg"><img src="${portrait(c)}" alt=""><figcaption>${c.name}</figcaption></figure>
      ${BEFORE.includes(c.id) ? '<span class="stamp">Inocente</span>' : ''}
    </div>`).join('')
  header(false)
  $('#announce').textContent = ''
}

function header(ended) {
  const solved = body.dataset.end === 'solved'
  const tag = $('#head-tag')
  tag.textContent = ended ? (solved ? 'Caso cerrado' : 'Caso sin resolver') : 'Etapa 3 de 3'
  tag.className = `tag ${ended && !solved ? 'tag--muted' : 'tag--brass'}`
  $('#head-title').textContent = ended ? 'El último tren' : 'Quién fue'
  $('#head-q').textContent = ended ? (solved ? 'Habéis señalado a la culpable.' : 'Se han gastado los 3 intentos.') : '¿Quién fue?'
  $('#live-state').innerHTML = ended ? '<span class="dot"></span> Emisión terminada' : '<span class="dot"></span> En directo'
  $('#live-state').className = ended ? 'is-off' : ''
}

/** The end state, laid out; `bare` leaves the print and report hidden for the choreography to bring in. */
function finalState(bare = false) {
  const solved = body.dataset.end === 'solved'
  const failed = body.dataset.read === 'fail'
  const known = solved || !failed
  board.classList.add('is-final'); finale.hidden = false; residue.hidden = true
  header(true)
  const fpol = $('#fpol')
  $('#fpol-img').src = known ? portrait(BY_ID[CULPRIT]) : ''
  $('#fpol-img').style.visibility = known ? 'visible' : 'hidden'
  $('#fpol-name').textContent = known ? name(CULPRIT) : 'Sin identificar'
  $('#fstamp').textContent = 'Culpable'
  const accused = solved ? BEFORE : [...BEFORE, LAST]
  // the print already carries the name: under it, how the room got there
  $('#named').textContent = solved ? 'Acertasteis al 3.er intento' : ''
  $('#tried').textContent = solved ? `Antes: ${accused.map(name).join(' · ')}` : `Acusasteis a ${accused.map(name).join(', ').replace(/, ([^,]*)$/, ' y $1')}`
  const paras = WALK[body.dataset.walk]
  const report = $('#report')
  report.hidden = known && paras.length === 0
  finale.classList.toggle('is-solo', report.hidden)
  $('#report-note').hidden = !failed
  const rb = $('#report-body')
  rb.hidden = failed
  rb.tabIndex = 0
  rb.dataset.size = paras.join('').length > 900 ? 'sm' : 'md'
  rb.innerHTML = bare ? '' : paras.map((p) => `<p>${p}</p>`).join('')
  rb.scrollTop = 0
  fpol.style.visibility = bare ? 'hidden' : 'visible'
  report.style.opacity = bare ? 0 : 1
  ;['#named', '#tried'].forEach((s) => ($(s).style.opacity = bare ? 0 : 1))
  $('#announce').textContent = solved ? `Caso resuelto. Fue ${name(CULPRIT)}.` : known ? `Caso sin resolver. Fue ${name(CULPRIT)}.` : 'Caso sin resolver.'
}

/* ---------- helpers for the travelling print ---------- */
const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }
const box = (r) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` })
function centreRect(scale = 0.58) {
  const h = innerHeight * scale, w = (h * 88) / 107
  return { x: (innerWidth - w) / 2, y: (innerHeight - h) / 2 - innerHeight * 0.03, w, h }
}
function makeActor(from) {
  const a = $('#fpol').cloneNode(true)
  a.removeAttribute('id'); a.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'))
  a.classList.add('actor')
  a.querySelector('img').src = portrait(BY_ID[CULPRIT]); a.querySelector('img').style.visibility = 'visible'
  a.querySelector('figcaption').textContent = name(CULPRIT)
  a.querySelector('.fstamp').textContent = 'Culpable'
  Object.assign(a.style, box(from), { visibility: 'visible', fontSize: `${from.w / 16}px` })
  document.body.append(a)
  return a
}
const moveActor = (a, from, to, opts, signal) =>
  anim(a, [{ ...box(from), fontSize: `${from.w / 16}px` }, { ...box(to), fontSize: `${to.w / 16}px` }], opts, signal)

/* ---------- the report types itself out ---------- */
async function typeReport(signal) {
  const rb = $('#report-body')
  const paras = WALK[body.dataset.walk]
  rb.innerHTML = ''
  for (const text of paras) {
    if (signal.aborted) return
    const p = document.createElement('p')
    rb.append(p)
    const started = performance.now()
    if (reduced()) {
      p.textContent = text
      await anim(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 400 }, signal)
    } else {
      p.classList.add('is-typing')
      // 45 characters a second: quicker than reading, so the room reads along, never waits on it
      for (let i = 1; i <= text.length; i++) {
        if (signal.aborted) return
        p.textContent = text.slice(0, i)
        if (i % 3 === 0) SFX.key()
        if (i % 40 === 0) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        await sleep(1000 / 45, signal)
      }
      p.classList.remove('is-typing')
    }
    p.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    // each paragraph stays until it could be read aloud (about 17 characters a second), 4 to 12 s in all
    const readMs = Math.min(12000, Math.max(4000, (text.length / 17) * 1000))
    await sleep(Math.max(900, readMs - (performance.now() - started)), signal)
  }
}

async function bringInFinal(actor, from, signal) {
  finalState(true)
  const fpol = $('#fpol'), to = rectOf(fpol)
  // the final print has its rotation; let the actor settle into it
  await Promise.all([
    moveActor(actor, from, to, { duration: 850 }, signal),
    anim(actor, [{ rotate: '0deg' }, { rotate: '-2.5deg' }], { duration: 850, composite: 'add' }, signal),
    anim($('#dark'), [{ opacity: getComputedStyle($('#dark')).opacity }, { opacity: 0 }], { duration: 700 }, signal),
    anim($('#spot'), [{ opacity: getComputedStyle($('#spot')).opacity }, { opacity: 0 }], { duration: 700 }, signal),
    anim($('#strings'), [{ opacity: 1 }, { opacity: 0 }], { duration: 350 }, signal),
  ])
  if (signal.aborted) return
  fpol.style.visibility = 'visible'; actor.remove(); $('#strings').innerHTML = ''; $('#strings').getAnimations().forEach((a) => a.cancel())
  const report = $('#report')
  report.style.opacity = 1
  await Promise.all([
    anim(report, [{ opacity: 0, translate: '5rem 1rem', rotate: '4deg' }, { opacity: 1, translate: '0 0', rotate: '0.7deg' }], { duration: 650, easing: SNAP }, signal),
    anim($('#named'), [{ opacity: 0, translate: '0 0.6rem' }, { opacity: 1, translate: '0 0' }], { duration: 500, delay: 200 }, signal),
    anim($('#tried'), [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 350 }, signal),
  ])
  await sleep(300, signal)
  if (!report.hidden && body.dataset.read !== 'fail') await typeReport(signal)
}

/* ---------- solved ---------- */
async function playSolved(signal) {
  const cells = [...grid.querySelectorAll('.cell')]
  const cell = cells.find((c) => c.dataset.id === CULPRIT)
  const pol = cell.querySelector('.polaroid')
  const from = rectOf(pol), mid = centreRect()
  $('#announce').textContent = `Caso resuelto. Fue ${name(CULPRIT)}.`

  // 1. everyone else steps back; the culprit's print lifts off the board to the centre
  cells.filter((c) => c !== cell).forEach((c) => anim(c, [{ opacity: 1, scale: 1, filter: 'none' }, { opacity: 0.25, scale: 0.92, filter: 'grayscale(1)' }], { duration: 500 }, signal))
  const actor = makeActor(from)
  pol.style.visibility = 'hidden'
  SFX.lift()
  anim($('#dark'), [{ opacity: 0 }, { opacity: 0.72 }], { duration: 650 }, signal)
  await Promise.all([moveActor(actor, from, mid, { duration: 760, easing: SNAP }, signal), anim(actor, [{ rotate: '-1.5deg' }, { rotate: '0deg' }], { duration: 760, composite: 'add' }, signal)])

  // 2. red string snaps in from the edges of the wall to the tack
  const tack = { x: mid.x + mid.w / 2, y: mid.y + 4 }
  const ends = [[-0.02, 0.12], [0.18, -0.03], [1.02, 0.08], [0.82, -0.03], [-0.02, 0.86], [1.02, 0.9]]
  const svg = $('#strings')
  for (const [i, [ex, ey]] of ends.entries()) {
    const x1 = ex * innerWidth, y1 = ey * innerHeight
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line')
    Object.entries({ x1, y1, x2: tack.x, y2: tack.y }).forEach(([k, v]) => line.setAttribute(k, v))
    const len = Math.hypot(tack.x - x1, tack.y - y1)
    line.style.strokeDasharray = len
    svg.append(line)
    anim(line, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 170, delay: i * 75, easing: THROW }, signal).then(() => !signal.aborted && SFX.twang(i))
  }
  await sleep(ends.length * 75 + 200, signal)

  // 3. the stamp: Culpable
  const st = actor.querySelector('.fstamp')
  SFX.thud()
  anim(st, [{ opacity: 0, scale: 2.4 }, { opacity: 1, scale: 1 }], { duration: 340, easing: STAMP }, signal)
  await sleep(300, signal)
  anim(actor, [{ translate: '0 0' }, { translate: '0.35rem 0.25rem' }, { translate: '-0.25rem -0.1rem' }, { translate: '0 0' }], { duration: 260, easing: 'linear' }, signal)
  await sleep(150, signal)
  SFX.solved()
  await sleep(650, signal)

  // 4. the scene is released: the barrier tape is pulled off the board's edges
  const [top, bottom] = residue.children
  SFX.peel(700)
  await Promise.all([
    anim(top, [{ translate: '0 0', rotate: '-0.8deg' }, { translate: '0 -260%', rotate: '-4deg' }], { duration: 700, easing: THROW }, signal),
    anim(bottom, [{ translate: '0 0', rotate: '0.6deg' }, { translate: '0 260%', rotate: '3deg' }], { duration: 700, delay: 120, easing: THROW }, signal),
  ])
  await sleep(250, signal)

  // 5. the print goes to its place on the board, the report is pinned beside it
  await bringInFinal(actor, mid, signal)
}

/* ---------- unsolved ---------- */
async function playExhausted(signal) {
  const failed = body.dataset.read === 'fail'
  const cells = [...grid.querySelectorAll('.cell')]
  const last = cells.find((c) => c.dataset.id === LAST)

  // 1. the third wrong accusation lands like the others
  const lp = last.querySelector('.polaroid')
  lp.classList.add('is-out')
  last.insertAdjacentHTML('beforeend', '<span class="stamp">Inocente</span>')
  anim(lp.querySelector('img'), [{ filter: 'none' }, { filter: 'grayscale(1) contrast(0.9) brightness(0.85)' }], { duration: 600 }, signal)
  await sleep(380, signal)
  SFX.wrong()
  anim(last.querySelector('.stamp'), [{ opacity: 0, scale: 2.2 }, { opacity: 1, scale: 1 }], { duration: 420, easing: STAMP }, signal)
  $('#acc-top').innerHTML = pips(0)
  $('#announce').textContent = `${name(LAST)} es inocente. Se han gastado todos los intentos.`
  await sleep(1000, signal)

  // 2. the lamp flickers and goes out
  SFX.flicker()
  await anim($('#dark'), [{ opacity: 0 }, { opacity: 0.55, offset: 0.12 }, { opacity: 0.12, offset: 0.22 }, { opacity: 0.7, offset: 0.4 }, { opacity: 0.3, offset: 0.5 }, { opacity: 0.94, offset: 0.75 }, { opacity: 0.94 }], { duration: 950, easing: 'steps(1, end)' }, signal)
  $('#dark').style.opacity = 0.94
  await sleep(450, signal)
  if (failed) {
    // the culprit could not be read: no spotlight, straight to the end with the retry
    finalState(); $('#report').style.opacity = 1
    await anim($('#dark'), [{ opacity: 0.94 }, { opacity: 0 }], { duration: 700 }, signal)
    return
  }

  // 3. one spotlight comes up on the culprit, where they stand in the grid
  const cell = cells.find((c) => c.dataset.id === CULPRIT)
  const pol = cell.querySelector('.polaroid')
  const from = rectOf(pol)
  const actor = makeActor(from)
  pol.style.visibility = 'hidden'
  const spot = $('#spot')
  const pool = (r) => box({ x: r.x - r.w * 0.9, y: r.y - r.h * 0.55, w: r.w * 2.8, h: r.h * 2.1 })
  Object.assign(spot.style, pool(from))
  SFX.spot()
  await anim(spot, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' }, signal)
  spot.style.opacity = 1
  $('#announce').textContent = `Caso sin resolver. Fue ${name(CULPRIT)}.`
  await sleep(700, signal)

  // 4. the print comes forward into the light; the name under it
  const mid = centreRect(0.52)
  await Promise.all([
    moveActor(actor, from, mid, { duration: 900 }, signal),
    anim(spot, [pool(from), pool(mid)], { duration: 900 }, signal),
  ])
  const label = document.createElement('p')
  label.className = 'mname'
  label.innerHTML = `<small>Fue</small>${name(CULPRIT)}`
  Object.assign(label.style, { left: `${mid.x + mid.w / 2}px`, top: `${mid.y + mid.h + innerHeight * 0.03}px` })
  document.body.append(label)
  SFX.sting()
  await anim(label, [{ opacity: 0, translate: '-50% 0.8rem' }, { opacity: 1, translate: '-50% 0' }], { duration: 600 }, signal)
  await sleep(350, signal)

  // 5. the worn stamp: Culpable
  SFX.thud()
  await anim(actor.querySelector('.fstamp'), [{ opacity: 0, scale: 2.2 }, { opacity: 1, scale: 1 }], { duration: 360, easing: STAMP }, signal)
  await sleep(900, signal)

  // 6. into the end state: the lamp comes back low, the report beside the print
  anim(label, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }, signal).then(() => label.remove())
  await bringInFinal(actor, mid, signal)
}

async function play() {
  preState()
  const signal = job.signal
  if (reduced()) {
    // reduced motion: no travel, no flicker; the end state fades in, then the paragraphs fade in one by one
    await sleep(500, signal)
    finalState(true)
    $('#fpol').style.visibility = 'visible'; $('#report').style.opacity = 1; ['#named', '#tried'].forEach((s) => ($(s).style.opacity = 1))
    await anim(finale, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
    if (!$('#report').hidden && body.dataset.read !== 'fail') await typeReport(signal)
    return
  }
  await (body.dataset.end === 'solved' ? playSolved(signal) : playExhausted(signal))
}

/** A refresh, or replayed events: the end is already in place, nothing moves, nothing sounds. */
function still() { preState(); finalState() }

document.addEventListener('DOMContentLoaded', () => {
  $('#play').addEventListener('click', play)
  $('#still').addEventListener('click', still)
  $('#retry').addEventListener('click', () => { body.dataset.read = 'ok'; document.querySelectorAll('.mock-bar [data-set^="read"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.set === 'read:ok'))); still() })
  document.querySelectorAll('.mock-bar [data-set]').forEach((b) => b.addEventListener('click', () => setTimeout(() => (board.classList.contains('is-final') ? still() : preState()))))
  const q = new URLSearchParams(location.search)
  ;['end', 'walk', 'reduced', 'read'].forEach((k) => q.has(k) && (body.dataset[k] = q.get(k)))
  if (q.get('state') === 'final') still()
  else preState()
  if (q.get('autoplay') === '1') play()
})
