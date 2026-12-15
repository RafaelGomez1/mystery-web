/* The solution moment, told like the finale: tape peeled, the answer alone, then the walkthrough typed out a
   paragraph at a time, then held and gone. It types at the finale's speed, but with short breaths: the reading time is given at the end, with the whole text up. */
const $ = (s, r = document) => r.querySelector(s)
const { dataset } = document.body
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const SNAP = 'cubic-bezier(0.25, 1.45, 0.45, 1)'

const TYPE_PER_SECOND = 45
const readMs = (text) => Math.min(12_000, Math.max(4_000, (text.length / 17) * 1000))
const ANSWER_MS = 1_000 // the answer alone
const BREATH_MS = 600 // between paragraphs
const HOLD_MS = 8_000 // the whole text, once told: never less than this
const typeMs = (text) => (text.length / TYPE_PER_SECOND) * 1000
/* A text that scrolls cannot be read back at the end, so only there each paragraph waits until it could be read. */
const paraMs = (text, scrolls) => (scrolls ? readMs(text) : typeMs(text) + BREATH_MS)
const ALONE_MS = 10_000 // a stage with no walkthrough

const P = [
  'El revisor no estaba de servicio esa noche, así que nadie más podía tocar la validadora del andén.',
  'La segunda llave del abrigo abre el cuarto del jefe de estación. Allí estaba el abono de Elvira, en el cajón de los objetos perdidos.',
  'El billete se validó a las 2:58, antes de que llegara el tren: alguien quería que pareciera que ella había subido. Solo le servía a quien conocía el horario y tenía la llave del cuarto.',
]
const LONG = [
  'El registro de la taquilla marca un solo abono usado después de las dos, y el número coincide con el que Elvira denunció como perdido tres días antes. Nadie lo había reclamado en la ventanilla.',
  'La cartera apareció vacía, pero seca. Aquella noche llovió hasta las cuatro, así que no pudo caerse en el andén descubierto, como dijo el jefe de estación en su primera declaración.',
  'En el cuadrante falta la firma del revisor. Si no estaba de servicio, la validadora solo se enciende con la llave maestra, y de esa llave hay dos copias: una en la central y otra en el cuarto del jefe.',
  'El reloj de la sala de espera va siete minutos atrasado. Con la hora corregida, la validación y la ronda del jefe de estación caen en el mismo minuto y en el mismo lugar.',
  'La nota de la cabina está escrita en el reverso de un parte de incidencias, un papel que no sale de la oficina. La letra de los números es la misma que la del cuadrante.',
]
const WALK = { none: [], short: [P[1]], normal: P, long: [...P, ...LONG] }
const Q = 'El tren llegó sin un solo pasajero a bordo, pero el billete de Elvira fue validado a las 2:58. ¿Quién pudo validarlo por ella?'
const ANSWER = 'Fue el jefe de estación, que tenía su abono.'

/* ---------- time ---------- */
let job
const reduced = () => dataset.reduced === 'on' || matchMedia('(prefers-reduced-motion: reduce)').matches
const sleep = (ms, signal) => new Promise((res) => { if (signal.aborted) return res(); const t = setTimeout(res, ms); signal.addEventListener('abort', () => { clearTimeout(t); res() }, { once: true }) })
const play = (el, kf, opts, signal) => { if (!signal.aborted) el.animate(kf, { easing: EASE, fill: 'both', ...opts }); return sleep(opts.duration + (opts.delay ?? 0), signal) }

/* ---------- sound, synthesized as src/display/sound.ts does ---------- */
let ctx
function burst(len, level, freq, q, delay = 0) {
  if (dataset.sound !== 'on') return
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  const at = ctx.currentTime + delay
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q
  g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  src.connect(f).connect(g).connect(ctx.destination); src.start(at)
}
const key = () => burst(0.018, 0.12 + Math.random() * 0.06, 2200 + Math.random() * 900, 2)
const slap = () => burst(0.08, 0.5, 900, 0.6)
const crackle = (ms) => { for (let i = 0; i < ms / 14; i++) burst(0.014, 0.25 * Math.random(), 3200 + Math.random() * 1500, 1.6, (i * 14) / 1000) }

/* ---------- the moment ---------- */
const tape = `<div class="tape"><div class="tape__track">${'<span>Confidencial · No abrir</span>'.repeat(14)}</div></div><i class="moment__curl"></i>`

async function solution() {
  job?.abort()
  job = new AbortController()
  const s = job.signal
  const walk = WALK[dataset.walk]
  const still = reduced()
  document.body.classList.add('is-playing')
  $('#stage').innerHTML = `
    <div class="moment moment--solution">
      <div class="moment__dim"></div>
      <div class="moment__sol">
        <article class="moment__sheet" aria-labelledby="answer">
          <header class="moment__head"><p class="moment__label">Solución · Etapa 2 de 3</p><p class="moment__q">${Q}</p></header>
          <div class="moment__body">
            <p class="moment__answer" id="answer">${ANSWER}</p>
            ${walk.length ? `<section class="moment__how" aria-label="Cómo se llega">
              <div class="sr-only">${walk.map((p) => `<p>${p}</p>`).join('')}</div>
              <div class="moment__walk" data-size="md" aria-hidden="true">${walk.map((p) => `<p><span class="told"></span><span class="rest">${p}</span></p>`).join('')}</div></section>` : ''}
          </div>
          <footer class="moment__foot"><button type="button" class="btn btn--secondary moment__close">Cerrar · OK</button></footer>
          <span class="moment__timer" aria-hidden="true"></span>
        </article>
        <div class="moment__seal moment__seal--a">${tape}</div>
        <div class="moment__seal moment__seal--b">${tape}</div>
      </div>
    </div>`
  const root = $('.moment'), dim = $('.moment__dim'), sheet = $('.moment__sheet'), answer = $('.moment__answer'), box = $('.moment__walk')
  // Larger type first; one step down only when the text really does not fit this screen with this answer.
  if (box && box.scrollHeight > box.clientHeight + 1) box.dataset.size = 'sm'
  const [a, b] = document.querySelectorAll('.moment__seal')
  $('.moment__close').addEventListener('click', close)
  $('.moment__close').focus({ preventScroll: true })

  if (still) {
    a.remove(); b.remove()
    $('.moment__timer').remove() // nothing runs down without motion
    answer.style.opacity = 1
    void play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s)
    await play(sheet, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, s)
  } else {
    void play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }, s)
    slap()
    void play(sheet, [{ opacity: 0, translate: '0 -3%', scale: '1.03' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: 420 }, s)
    void play(a, [{ opacity: 0, scale: '1.08' }, { opacity: 1, scale: '1' }], { duration: 260, delay: 80, easing: SNAP }, s)
    await play(b, [{ opacity: 0, scale: '1.08' }, { opacity: 1, scale: '1' }], { duration: 260, delay: 200, easing: SNAP }, s)
    await sleep(380, s)
    await peel(a, 'ltr', 640, s)
    await peel(b, 'rtl', 600, s)
    void play(answer, [{ opacity: 0, translate: '0 0.6rem' }, { opacity: 1, translate: '0 0' }], { duration: 480 }, s)
  }
  if (s.aborted) return

  // The whole time is known before the telling starts, so the bar is true from the first second.
  const scrolls = Boolean(box) && box.scrollHeight > box.clientHeight + 1
  const telling = walk.reduce((ms, p) => ms + paraMs(p, scrolls), 0)
  const reading = (walk.join(' ').length / 17) * 1000
  const total = walk.length ? ANSWER_MS + telling + Math.max(HOLD_MS, reading - telling) : ALONE_MS
  const ends = performance.now() + total
  if (!still) void play($('.moment__timer'), [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: total, easing: 'linear' }, s)
  if (walk.length) {
    await sleep(ANSWER_MS, s)
    await tell(box, walk, still, scrolls, s)
  }
  await sleep(ends - performance.now(), s)
  if (!s.aborted) await leave(root, s)
}

async function tell(box, walk, still, scrolls, s) {
  for (const [i, text] of walk.entries()) {
    const start = performance.now()
    const p = box.children[i]
    const [told, rest] = p.children
    if (still) {
      told.textContent = text; rest.textContent = ''
      void play(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 }, s)
      follow(box, p)
    } else {
      const caret = document.createElement('i')
      caret.className = 'caret'
      told.after(caret)
      // By the clock, not by counting timers: a slow TV types in bigger steps instead of falling behind the bar.
      let n = 0, keys = 0
      while (n < text.length && !s.aborted) {
        n = Math.min(text.length, Math.max(n + 1, Math.floor(((performance.now() - start) / 1000) * TYPE_PER_SECOND)))
        told.textContent = text.slice(0, n)
        rest.textContent = text.slice(n)
        if (Math.floor(n / 3) > keys) { keys = Math.floor(n / 3); key() }
        follow(box, caret)
        await sleep(1000 / TYPE_PER_SECOND, s)
      }
      caret.remove()
    }
    if (s.aborted) return
    await sleep(paraMs(text, scrolls) - (performance.now() - start), s)
  }
}
/* keeps the line being told in view, with one line of air under it */
function follow(box, el) {
  const line = parseFloat(getComputedStyle(box).lineHeight)
  const over = el.getBoundingClientRect().bottom + line - box.getBoundingClientRect().bottom
  if (over > line * 0.5) box.scrollTo({ top: box.scrollTop + over, behavior: reduced() ? 'auto' : 'smooth' })
}
async function peel(seal, dir, ms, s) {
  const strip = $('.tape', seal), curl = $('.moment__curl', seal)
  crackle(ms)
  curl.dataset.dir = dir
  curl.style.opacity = 1
  const start = performance.now()
  for (let t = 0; t < 1 && !s.aborted; ) {
    await new Promise(requestAnimationFrame)
    t = Math.min(1, (performance.now() - start) / ms)
    const p = (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * 100
    strip.style.clipPath = dir === 'ltr' ? `inset(-30% 0 -30% ${p}%)` : `inset(-30% ${p}% -30% 0)`
    curl.style.left = `${dir === 'ltr' ? p : 100 - p}%`
    curl.style.scale = `1 ${1 + Math.sin(t * Math.PI) * 0.25}`
  }
  seal.style.visibility = 'hidden'
}
async function leave(root, s) {
  await play(root, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }, s)
  if (!s.aborted) clear()
}
function clear() {
  job?.abort()
  $('#stage').innerHTML = ''
  document.body.classList.remove('is-playing')
  $('#play').focus()
}
function close() {
  const root = $('.moment')
  if (!root) return
  job.abort()
  job = new AbortController()
  void leave(root, job.signal)
}

/* ---------- mockup plumbing ---------- */
addEventListener('keydown', (e) => {
  if (!$('.moment')) return
  if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); close() }
  const box = $('.moment__walk')
  if (box && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) box.scrollBy({ top: (e.key === 'ArrowUp' ? -1 : 1) * box.clientHeight * 0.6, behavior: 'smooth' })
})
const mark = () => document.querySelectorAll('[data-set]').forEach((b) => { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String(dataset[k] === v)) })
document.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => { const [k, v] = b.dataset.set.split(':'); dataset[k] = v; mark() }))
$('#play').addEventListener('click', solution)
mark()
