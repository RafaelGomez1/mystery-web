const q = new URLSearchParams(location.search)
const v = ['a', 'b', 'c'].includes(q.get('v')) ? q.get('v') : 'a'
const GOOD = '04817352'
const root = document.querySelector('#root')
document.documentElement.classList.add('is-wall')
document.body.dataset.v = v

const slots = [0, 4].map((from) => `<span class="group">${[0, 1, 2, 3].map((i) => `<span class="slot" data-i="${from + i}"><b></b></span>`).join('')}</span>`).join('')
const tack = '<svg class="tack" viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="11.5" cy="13" rx="7" ry="5.5" fill="rgb(0 0 0 / .4)"/><circle cx="10" cy="9.5" r="7.5" fill="#b8962a"/><circle cx="9.4" cy="8.8" r="6.2" fill="#e8c547"/><ellipse cx="7.6" cy="6.6" rx="2.2" ry="1.5" fill="#fff3b0" transform="rotate(-35 7.6 6.6)"/></svg>'
const field = (before = '', after = '') => `
  <div class="field">${before}<div class="slots" aria-hidden="true">${slots}</div>${after}
    <input id="code" aria-label="Código del tablero" aria-describedby="msg" inputmode="none" autocomplete="off" maxlength="8" spellcheck="false"></div>`
const msg = '<p class="msg" id="msg" role="alert"></p>'
const key = (d) => `<button type="button" class="key" data-d="${d}">${d}</button>`
const del = '<button type="button" class="key key--del">Borrar</button>'
const go = '<button type="submit" class="key key--go" disabled>Entrar</button>'
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(key).join('')
const pad = `<div class="pad" role="group" aria-label="Teclado numérico">${digits}${del}${go}</div>`
const brand = '<p class="brand">Kulprits</p>'
const head = '<div class="head"><i class="rule"></i><h1>Conectar <span>el tablero</span></h1><p class="lead">El código de 8 cifras está en el móvil del inspector.</p></div>'

root.innerHTML = `<main class="join"><form>${{
  a: `${brand}${head}<div class="desk"><div class="ticket"><div class="ticket__side"><span>Tablero</span></div><div class="ticket__body">
        <p class="ticket__head"><span>Código del tablero</span><span class="ticket__one">Válido para una pantalla</span></p>${field()}</div><span class="stamp" aria-hidden="true">Acceso concedido</span></div>${msg}${pad}</div>`,
  b: `${brand}<div class="machine"><div class="sheet"><h1>Conectar el tablero</h1><p class="lead">El código de 8 cifras está en el móvil del inspector.</p>${field()}${msg}</div>
        <div class="body"><p class="body__brand">Central · Teletipo</p>${pad}</div></div>`,
  c: `<div class="band">${brand}${head}</div><div class="felt"><svg class="string" aria-hidden="true"><path/></svg>${field()}</div><div class="side">${msg}${pad}</div>`,
}[v]}</form></main>`

if (v === 'c') document.querySelectorAll('.slot').forEach((s) => s.insertAdjacentHTML('beforeend', tack))

const input = document.querySelector('#code')
const form = document.querySelector('form')
const message = document.querySelector('#msg')
const goKey = document.querySelector('.key--go')
let code = ''
let state = 'idle'

function paint() {
  form.dataset.state = state
  input.value = code
  document.querySelectorAll('.slot').forEach((s, i) => {
    s.classList.toggle('is-filled', i < code.length)
    s.classList.toggle('is-next', i === code.length && state === 'idle')
    s.querySelector('b').textContent = code[i] ?? ''
  })
  goKey.disabled = code.length !== 8 || state === 'sending' || state === 'granted'
  goKey.textContent = state === 'sending' || state === 'granted' ? 'Entrando…' : 'Entrar'
  message.textContent = state === 'error' ? 'Código sin caso abierto. Compruébalo.' : state === 'granted' ? 'Acceso concedido' : ''
  if (v === 'c') string()
}
/** The red string runs from tack to tack along each row, above the digits: it never crosses one. */
function string() {
  const svg = document.querySelector('.string')
  const o = svg.getBoundingClientRect()
  const at = [...document.querySelectorAll('.slot.is-filled .tack')].map((t) => {
    const r = t.getBoundingClientRect()
    return [r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top]
  })
  svg.querySelector('path').setAttribute('d', at.map(([x, y], i) => {
    if (i % 4 === 0) return `M${x} ${y}`
    const [px, py] = at[i - 1]
    return `Q${(x + px) / 2} ${(y + py) / 2 + 10} ${x} ${y}`
  }).join(''))
}
function change(next) {
  if (state === 'granted' || state === 'sending') return
  code = next.replace(/\D/g, '').slice(0, 8)
  state = 'idle'
  paint()
  if (code.length === 8) submit()
}
function submit() {
  if (code.length !== 8 || state === 'sending' || state === 'granted') return
  state = 'sending'
  paint()
  setTimeout(() => { state = code === GOOD ? 'granted' : 'error'; paint() }, 500)
}
input.addEventListener('input', () => change(input.value))
form.addEventListener('submit', (e) => { e.preventDefault(); submit() })
document.querySelector('.pad').addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (b?.dataset.d) change(code + b.dataset.d)
  else if (b?.classList.contains('key--del')) change(code.slice(0, -1))
})

// The same arrow rule as src/display/remote.ts (nearest control on screen).
addEventListener('keydown', (e) => {
  if (/^\d$/.test(e.key) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); change(code + e.key); return }
  if (!e.key.startsWith('Arrow')) return
  const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown'
  const sign = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1
  const active = document.activeElement === document.body ? input : document.activeElement
  const from = active.getBoundingClientRect()
  let best, bestScore = Infinity
  for (const el of form.querySelectorAll('button:not(:disabled), input')) {
    if (el === active) continue
    const b = el.getBoundingClientRect()
    const c = (r) => (vertical ? (r.top + r.bottom) / 2 : (r.left + r.right) / 2)
    const size = (r) => (vertical ? r.height : r.width)
    if ((c(b) - c(from)) * sign <= Math.max(1, Math.min(size(b), size(from)) / 4)) continue
    const gap = vertical ? (sign > 0 ? b.top - from.bottom : from.top - b.bottom) : sign > 0 ? b.left - from.right : from.left - b.right
    const aside = vertical ? Math.max(0, b.left - from.right, from.left - b.right) : Math.max(0, b.top - from.bottom, from.top - b.bottom)
    const off = vertical ? Math.abs(b.left + b.right - from.left - from.right) / 2 : Math.abs(b.top + b.bottom - from.top - from.bottom) / 2
    const score = Math.max(0, gap) + aside * 3 + off * 0.3
    if (score < bestScore) { bestScore = score; best = el }
  }
  if (best) { e.preventDefault(); best.focus() }
})

const preset = { partial: ['04817', 'idle'], error: ['04817353', 'error'], granted: [GOOD, 'granted'] }[q.get('state')]
if (preset) [code, state] = preset
await document.fonts.ready
paint()
input.focus()
addEventListener('resize', paint)

if (q.get('chrome') !== '0') {
  const link = (k, val, label) => { const p = new URLSearchParams(q); p.set(k, val); return `<a href="?${p}" ${(k === 'v' ? v : (q.get('state') ?? 'empty')) === val ? 'aria-current="true"' : ''}>${label}</a>` }
  document.body.insertAdjacentHTML('beforeend', `<nav class="review">${link('v', 'a', 'A Resguardo')}${link('v', 'b', 'B Teletipo')}${link('v', 'c', 'C Corcho')}<i></i>${link('state', 'empty', 'Vacío')}${link('state', 'partial', 'A medias')}${link('state', 'error', 'Error')}${link('state', 'granted', 'Concedido')}</nav>`)
}
