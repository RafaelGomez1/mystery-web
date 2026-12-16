/* Audición de sonidos de la pantalla. Mockup, no es código de la app.
   Cada grabación se recorta al primer sonido audible y se iguala de volumen según su nivel. */
const CLIPS = {
  timpani: ['369/369394_5622625', 'Timpani C2', 'Terry93D'],
  failure: ['456/456963_6456158', 'Failure Drum 2', 'FunWithSound'],
  piano: ['578/578358_10522382', 'Dissonant Piano Sting 8', 'nomiqbomi'],
  prison: ['613/613498_13597948', 'Prison Cell Door', 'endritprenku'],
  jail: ['80/80449_914292', 'JailDoorClose', 'TurtleLG'],
  trapped: ['706/706754_13504080', "You've been trapped", 'xkeril'],
  nightmare: ['706/706752_13504080', 'Nightmare', 'xkeril'],
  spooky: ['578/578370_10522382', 'Spooky Sting', 'nomiqbomi'],
  galaxy: ['824/824754_14674513', 'Phone call vibration (Galaxy A55)', 'TheKingler'],
  vibra: ['753/753346_13504080', 'Short vibraphone melody (loop)', 'xkeril'],
  marimba: ['879/879785_19512113', 'Marimba Notification', 'Qvantor'],
  cellnote: ['814/814938_16797267', 'Cellphone Notification', 'Yoyamen1212'],
  chime: ['879/879791_19512113', 'Message Received Chime', 'Qvantor'],
  duct: ['223/223375_1621161', 'Duct Tape 1', '_natiKatz'],
  shortrip: ['256/256307_2276808', 'Short Ripping Sound', 'Kodack'],
  unroll: ['245/245199_1282865', 'duct tape unroll 6', 'AlaskaRobotics'],
  peeling: ['618/618541_11526892', 'Peeling and Ripping Off Tape', 'Jarebear1223'],
  stretch: ['151/151446_197046', 'Ripping/unravelling packaging tape', 'elle-trudgett'],
  thump: ['683/683031_4257513', 'Thump', 'mpuffenbarger'],
  stamp: ['470/470710_9906084', 'traditional stamp', 'I.fekry'],
  sharpie: ['337/337088_5923045', 'writing - sharpie 01', 'Anthousai'],
  circle: ['371/371330_6912397', 'Marker Circle', 'TubbsMedia'],
  scribble: ['211/211247_1506161', 'Scribble', 'Tomoyo Ichijouji'],
  pencil: ['376/376705_3302313', 'Writing with pencil 2', 'fthgurdy'],
  eraser: ['119/119143_1990695', 'Pencil Eraser', 'esperri'],
  erasing: ['383/383861_7146007', 'Pencil Eraser Erasing', 'usuario borrado'],
  slide: ['154/154403_2592496', 'paper slide', 'semccab'],
  slide2: ['464/464302_775844', 'PaperSlide', 'eyesonlegs'],
  crumple: ['151/151231_140737', 'Crumpling Paper', 'OwlStorm'],
  crumple2: ['197/197179_127497', 'Paper Crumpled 001', 'razrox'],
  toss: ['153/153341_2385138', '014_throw_paper', 'Lau7'],
  fastrip: ['342/342541_6148875', 'Fast Paper Rip', 'sgrowe'],
  tearing: ['181/181773_3153523', 'tearing paper4', 'keweldog'],
  key: ['380/380137_3249786', 'Typewriter single key 2', 'yottasounds'],
  key2: ['160/160678_1554918', 'typewriter', 'BMacZero'],
  flicker: ['484/484157_1655334', 'fluorescent light flickering 1', 'TemperMode'],
}
// Nivel de cada familia: RMS del tramo más fuerte, en dB.
const LEVEL = { main: -13, mid: -18, low: -26 }

// Cada sonido: nombre, cuándo suena, nivel y opciones. La primera opción es la acordada; `hoy` es el generado actual.
// opciones: c clip, len recorte, fade salida, rate tono, rand empieza al azar, rep repite una toma corta, loop, shelf refuerzo de agudos, mas capas extra
const GROUPS = [
  ['Los cinco principales', [
    ['wrong', 'Intento fallido', 'Al caer el sello «Inocente».', 'main', 'wrong', [
      { c: 'timpani', len: 1.5, fade: 0.7 }, { c: 'failure' }, { c: 'piano', len: 2.5, fade: 1 }]],
    ['solved', 'Caso resuelto', 'Tras el sello «Culpable».', 'main', 'solved', [
      { c: 'prison' }, { c: 'jail', len: 5, fade: 1.2 }]],
    ['sting', 'Sin intentos', 'Al aparecer el nombre del culpable. Se apaga cuando empieza el informe.', 'main', 'sting', [
      { c: 'trapped', len: 4, fade: 1.4 }, { c: 'nightmare', len: 4, fade: 1.4 }, { c: 'spooky', len: 4, fade: 1.4 }]],
    ['ring', 'Llamada', 'Hasta 20 segundos, o hasta que se contesta.', 'main', 'RING', [
      { c: 'galaxy', len: 20, loop: true, shelf: 9, note: 'Solo vibración, con los agudos reforzados para la tele' },
      { c: 'galaxy', len: 20, loop: true, note: 'Solo vibración, tal cual' },
      { c: 'galaxy', len: 20, loop: true, shelf: 9, gain: -7, mas: [{ c: 'vibra', len: 20, loop: true }], note: 'Vibración con la melodía de vibráfono encima' }]],
    ['message', 'Mensaje y pista', 'Al llegar un mensaje o una pista.', 'main', 'message', [
      { c: 'marimba', gain: -2 }, { c: 'cellnote', gain: -2 }, { c: 'chime', gain: -2 }]],
  ]],
  ['Cinta y sellos', [
    ['stamp', 'Sello', 'Sobre el culpable, al final.', 'mid', 'stamp', [{ c: 'stamp', len: 0.9, fade: 0.3 }, { c: 'thump' }]],
    ['tapeRip', 'Cinta que se rompe', 'Al abrirse una etapa.', 'mid', 'tapeRip', [{ c: 'duct' }, { c: 'shortrip', len: 0.8, fade: 0.2 }]],
    ['tapePeel', 'Cinta que se despega', 'Solución y final resuelto.', 'mid', 'tapePeel', [{ c: 'unroll', len: 0.9, fade: 0.2 }, { c: 'peeling', len: 0.9, fade: 0.2 }]],
    ['tapeStretch', 'Cinta que se tensa', 'Antes de romperse.', 'mid', 'tapeStretch', [{ c: 'stretch', len: 0.4, fade: 0.1 }]],
    ['tapeSlap', 'Tira pegada', 'Tiras pequeñas contra la pared.', 'mid', 'tapeSlap', [{ c: 'thump', len: 0.25, fade: 0.12, rate: 1.35, gain: -4 }]],
    ['tapeThud', 'Tira ancha', 'Al empezar la acusación.', 'mid', 'tapeThud', [{ c: 'thump', rate: 0.75, gain: 3 }]],
  ]],
  ['Escritura y papel', [
    ['marker', 'Rotulador', 'Al escribir un pósit. Hoy es el mismo sonido que el lápiz.', 'low', 'pen', [{ c: 'sharpie', len: 2, fade: 0.08, rand: true }, { c: 'circle', len: 2, fade: 0.08, rand: true }]],
    ['pencil', 'Lápiz', 'Al escribir en el cuaderno.', 'low', 'pen', [{ c: 'scribble', len: 2, rep: true }, { c: 'pencil', len: 2, fade: 0.08, rand: true }]],
    ['rub', 'Goma', 'Al borrar.', 'low', 'rub', [{ c: 'eraser', len: 1.2, fade: 0.08, rand: true }, { c: 'erasing', len: 1.2, fade: 0.08, rand: true }]],
    ['paper', 'Papel que se mueve', 'Al colocar o quitar una nota.', 'low', 'paper', [{ c: 'slide', len: 0.6, fade: 0.2 }, { c: 'slide2', len: 0.6, fade: 0.2 }]],
    ['crumple', 'Papel arrugado', 'Al quitar una nota.', 'low', 'crumple', [{ c: 'crumple', len: 0.75, fade: 0.2 }, { c: 'crumple2', len: 0.75, fade: 0.2 }]],
    ['toss', 'A la papelera', 'La nota quitada.', 'low', 'toss', [{ c: 'toss' }]],
    ['tear', 'Hoja arrancada', 'Al terminar el teletipo.', 'mid', 'tear', [{ c: 'fastrip' }, { c: 'tearing', len: 0.9, fade: 0.2 }]],
    ['key', 'Tecla de máquina', 'Mientras se escribe el informe.', 'low', 'key', [{ c: 'key', gain: -9 }, { c: 'key2', gain: -9 }]],
    ['lampOut', 'La lámpara falla', 'Tras el último intento fallido, antes del foco.', 'mid', 'lampOut', [{ c: 'flicker', len: 0.95, fade: 0.04, hum: true, note: 'Parpadeo grabado y el zumbido grave generado' }]],
  ]],
]
const SOUNDS = Object.fromEntries(GROUPS.flatMap(([, list]) => list.map((s) => [s[0], { name: s[1], level: s[3], today: s[4], opts: [...s[5], { today: s[4] }] }])))

/* ---------- motor ---------- */
const RealCtx = window.AudioContext ?? window.webkitAudioContext
const ctx = new RealCtx()
const limiter = ctx.createDynamicsCompressor()
limiter.threshold.value = -4
limiter.ratio.value = 20
limiter.attack.value = 0.002
const hp = ctx.createBiquadFilter()
hp.type = 'highpass'
hp.frequency.value = 10
hp.Q.value = 0.7
hp.connect(limiter).connect(ctx.destination)
let bus
const newBus = () => {
  bus = ctx.createGain()
  bus.connect(hp)
}
newBus()
// El motor de hoy suena por el mismo bus: así «Parar todo» y el altavoz de tele también le afectan.
window.AudioContext = function () {
  return new Proxy(ctx, {
    get: (t, k) => {
      if (k === 'destination') return bus
      const v = t[k]
      return typeof v === 'function' ? v.bind(t) : v
    },
  })
}
const hoy = window.MotorHoy.sound
hoy.unlock()
hoy.set({ muted: false })

const buffers = {}
const failed = new Set()
const db = (v) => 10 ** (v / 20)
/** Primer instante audible y volumen del tramo más fuerte. */
function measure(buffer) {
  const data = buffer.getChannelData(0)
  const win = Math.floor(buffer.sampleRate * 0.02)
  const rms = []
  for (let i = 0; i + win <= data.length; i += win) {
    let sum = 0
    for (let j = i; j < i + win; j++) sum += data[j] * data[j]
    rms.push(Math.sqrt(sum / win))
  }
  const peak = Math.max(...rms, 1e-5)
  const first = rms.findIndex((v) => v > peak * 0.06)
  let last = rms.length - 1
  while (last > first && rms[last] < peak * 0.01) last--
  return { start: Math.max(0, first * 0.02 - 0.01), end: Math.min(buffer.duration, (last + 1) * 0.02), peak }
}
async function load(id) {
  try {
    const res = await fetch(`https://cdn.freesound.org/previews/${CLIPS[id][0]}-hq.mp3`)
    if (!res.ok) throw new Error(String(res.status))
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer())
    buffers[id] = { buffer, ...measure(buffer) }
  } catch (e) {
    failed.add(id)
    console.error('No carga', id, e)
  }
}

let stops = []
let timers = []
function stopAll() {
  timers.forEach(clearTimeout)
  timers = []
  stops.forEach((f) => f())
  stops = []
  const old = bus
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
  setTimeout(() => old.disconnect(), 400)
  newBus()
}
const later = (ms, f) => timers.push(setTimeout(f, ms))

function shot(clip, { at, from, dur, gain, rate = 1, fade = 0.02, loop, shelf }) {
  const src = ctx.createBufferSource()
  src.buffer = clip.buffer
  src.playbackRate.value = rate
  if (loop) Object.assign(src, { loop: true, loopStart: clip.start, loopEnd: clip.end })
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + 0.005)
  g.gain.setValueAtTime(gain, Math.max(at + 0.006, at + dur - fade))
  g.gain.linearRampToValueAtTime(0, at + dur)
  let tail = src
  if (shelf) {
    const f = ctx.createBiquadFilter()
    f.type = 'highshelf'
    f.frequency.value = 900
    f.gain.value = shelf
    tail = src.connect(f)
  }
  tail.connect(g).connect(bus)
  src.start(at, from)
  src.stop(at + dur + 0.02)
}
/** Zumbido grave al quedarse a oscuras: el de `lampOut` de hoy. */
function hum(at) {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.frequency.setValueAtTime(70, at)
  o.frequency.exponentialRampToValueAtTime(38, at + 1.6)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(0.28, at + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6)
  o.connect(g).connect(bus)
  o.start(at)
  o.stop(at + 1.7)
}
/** Suena una opción; `seconds` la ajusta a lo que dura la escritura. */
function play(key, index = chosen(key), seconds) {
  const s = SOUNDS[key]
  const o = s.opts[index]
  if (o.today === 'RING') return void stops.push(hoy.startRing())
  if (o.today) return hoy.play(o.today, seconds)
  voice(o, s.level, seconds)
  o.mas?.forEach((extra) => voice(extra, s.level, seconds))
}
function voice(o, level, seconds) {
  const clip = buffers[o.c]
  if (!clip) return
  const at = ctx.currentTime + 0.02
  const rate = o.rate ?? 1
  const avail = (clip.end - clip.start) / rate
  const gain = db(LEVEL[level] + (o.gain ?? 0)) / clip.peak
  const want = seconds ?? o.len
  if (o.rep) {
    // Una toma corta repetida: cada pasada cambia un poco de tono y de fuerza.
    for (let t = 0; t < want - 0.05; ) {
      const r = 0.9 + Math.random() * 0.22
      const d = Math.min((clip.end - clip.start) / r, want - t)
      shot(clip, { at: at + t, from: clip.start, dur: d, gain: gain * (0.8 + Math.random() * 0.2), rate: r, fade: 0.04 })
      t += d + 0.03
    }
    return
  }
  const dur = o.loop ? want : Math.min(want ?? avail, avail)
  const from = clip.start + (o.rand ? Math.random() * Math.max(0, avail - dur) : 0)
  shot(clip, { at, from, dur, gain, rate, fade: o.fade, loop: o.loop, shelf: o.shelf })
  if (o.hum) hum(at + 0.72)
}

/* ---------- elección ---------- */
const KEY = 'mockup.sonidos.v1'
let picks = {}
try { picks = JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { /* sin guardar */ }
const chosen = (key) => Math.min(picks[key] ?? 0, SOUNDS[key].opts.length - 1)
const title = (o) => (o.today ? 'Generado (el de hoy)' : [o, ...(o.mas ?? [])].map((x) => CLIPS[x.c][1]).join(' + '))
const summary = () => Object.entries(SOUNDS).map(([key, s]) => {
  const o = s.opts[chosen(key)]
  return `${s.name}: ${title(o)}${o.note ? ` (${o.note.toLowerCase()})` : ''}`
}).join('\n')

/* ---------- secuencias ---------- */
const keys = (ms, n = 36) => { for (let i = 0; i < n; i++) later(ms + i * 67, () => play('key')) }
const SEQS = [
  ['Intento fallido', () => play('wrong')],
  ['Caso resuelto', () => {
    hoy.play('lift')
    for (let i = 0; i < 6; i++) later(760 + i * 75 + 150, () => hoy.play('string'))
    later(1410, () => play('stamp'))
    later(1890, () => play('solved'))
    later(2390, () => play('tapePeel'))
    later(3650, () => hoy.play('lift'))
    later(5200, () => keys(0))
  }],
  ['Sin intentos', () => {
    play('wrong')
    const t = 1700
    later(t, () => play('lampOut'))
    later(t + 950, () => hoy.play('spotlight'))
    later(t + 2670, () => play('sting'))
    later(t + 3770, () => play('stamp'))
    later(t + 5430, () => hoy.play('lift'))
    later(t + 6700, () => keys(0))
  }],
  ['Llamada (20 s)', () => play('ring')],
  ['Llamada contestada a los 4 s', () => { play('ring'); later(4000, stopAll) }],
  ['Pósit nuevo', () => { later(660, () => play('marker', undefined, 2)); later(3580, () => play('paper')) }],
  ['Corrección en el cuaderno', () => { later(350, () => play('rub', undefined, 1.2)); later(2700, () => play('pencil', undefined, 2)) }],
  ['Nota retirada', () => { play('paper'); later(680, () => play('crumple')); later(1400, () => play('toss')) }],
  ['Etapa abierta', () => { play('tapeStretch'); later(1100, () => play('tapeRip')) }],
  ['Empieza la acusación', () => { for (let i = 0; i < 3; i++) later(i * 150 + 120, () => play('tapeSlap')); later(900, () => play('tapeThud')) }],
  ['Teletipo', () => { [0, 800, 1600].forEach((ms) => later(ms, () => hoy.play('teletype', 0.65))); later(2600, () => play('tear')) }],
]

/* ---------- página ---------- */
const $ = (id) => document.getElementById(id)
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids)
  return n
}
const run = (f) => () => { void ctx.resume(); stopAll(); f() }
for (const [name, f] of SEQS) $('seqs').append(el('button', { type: 'button', className: 'btn', textContent: name, onclick: run(f) }))
for (const [name, list] of GROUPS) {
  const box = el('div', { className: 'sounds' })
  for (const [key, label, when] of list) {
    const field = el('fieldset', { className: 'sound' }, el('legend', { textContent: label }), el('p', { textContent: when }))
    SOUNDS[key].opts.forEach((o, i) => {
      const radio = el('input', { type: 'radio', name: key, checked: chosen(key) === i, onchange: () => {
        picks[key] = i
        try { localStorage.setItem(KEY, JSON.stringify(picks)) } catch { /* sin guardar */ }
        $('out').value = summary()
      } })
      const info = el('small', { textContent: o.note ?? '' })
      const text = el('span', {}, title(o), info)
      const row = el('div', { className: 'opt' },
        el('button', { type: 'button', className: 'opt__play', textContent: 'Escuchar', ariaLabel: `Escuchar ${label}: ${title(o)}${o.note ? `, ${o.note}` : ''}`, onclick: run(() => play(key, i)) }),
        el('label', {}, radio, text))
      if (o.c) {
        row.dataset.clips = [o, ...(o.mas ?? [])].map((x) => x.c).join(' ')
        const id = CLIPS[o.c][0].match(/\/(\d+)_/)[1]
        info.append(o.note ? '. ' : '', 'De ', el('a', { href: `https://freesound.org/s/${id}/`, target: '_blank', rel: 'noreferrer', textContent: CLIPS[o.c][2] }))
      }
      field.append(row)
    })
    box.append(field)
  }
  $('groups').append(el('section', { className: 'group' }, el('h2', { className: 'title', textContent: name }), box))
}
$('out').value = summary()
$('stop').onclick = stopAll
$('tv').onchange = (e) => hp.frequency.setTargetAtTime(e.target.checked ? 220 : 10, ctx.currentTime, 0.02)
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(summary())
    $('state').textContent = 'Copiado'
  } catch {
    $('out').focus()
    $('out').select()
    $('state').textContent = 'No se ha podido copiar: cópialo del cuadro del final'
  }
}

const ids = Object.keys(CLIPS)
let done = 0
const queue = [...ids]
const ready = Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    await load(queue.shift())
    $('state').textContent = `Cargando ${++done} de ${ids.length}`
  }
})).then(() => {
  $('state').textContent = failed.size ? `No han cargado ${failed.size} de ${ids.length}. Recarga la página` : `${ids.length} grabaciones listas`
  for (const row of document.querySelectorAll('[data-clips]')) {
    if (!row.dataset.clips.split(' ').some((c) => failed.has(c))) continue
    row.classList.add('is-failed')
    row.querySelector('button').disabled = true
    row.querySelector('small').prepend('No ha cargado. ')
  }
})
window.__audicion = { ctx, buffers, failed, ready, play, SOUNDS, hp, limiter }
