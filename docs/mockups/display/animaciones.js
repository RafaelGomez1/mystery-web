/* Display board animations mockup. One shared paper simulation (peel, lift, crumple, toss, drop) feeds two
   renderers so the comparison is only about rendering: a Canvas 2D textured mesh and a three.js lit mesh.
   Mockup only: the real implementation lives in src/display and follows the brief that comes out of this. */

const $ = (s, r = document) => r.querySelector(s)
const board = $('#board')
const bin = $('#bin')
const perfEl = $('#perf')
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
let speed = 1
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let busy = false

const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize)
const wait = (ms) => new Promise((r) => setTimeout(r, ms / speed))
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * (3 - 2 * t)
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const outCubic = (t) => 1 - Math.pow(1 - t, 3)
const hash = (i, j, s = 0) => { const x = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x) }
function vnoise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), fx = smooth(x - i), fy = smooth(y - j)
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), fx), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), fx), fy)
}
function anim(el, kf, o) {
  return el.animate(kf, { easing: EASE, fill: 'both', ...o, duration: o.duration / speed, delay: (o.delay ?? 0) / speed })
}
const done = (a) => a.finished.catch(() => {})
const esc = (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] ?? c
const words = (text) => text.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="ch">${esc(c)}</span>`).join('')}</span>`).join(' ')

/* ---------------- the board ---------------- */

const POLAROIDS = [['desmond', 'Don Aurelio', 14, 27, -3], ['eleanor', 'Elvira Montes', 46, 25, 2], ['felix', 'Ramón el revisor', 77, 28, -1.5]]
const RESTING = [['Mismos guantes que el revisor.', 27, 30, 3], ['Billete validado a las 2:58.', 90, 31, -2.5]]
const SLOTS = [['No estaba de servicio esa noche.', 59, 27, -2], ['Nadie la vio subir al tren.', 77, 66, 3], ['¿Quién tenía la llave?', 46, 63, -1.5]]
const PAD = { x: 13, y: 76 }

function noteEl(text, x, y, r) {
  const el = document.createElement('div')
  el.className = 'note'
  el.style.cssText = `left:${x}%;top:${y}%;--r:${r}deg`
  el.innerHTML = `<div class="note__shadow"></div><div class="note__sheet"><p class="note__text">${words(text)}</p><span class="note__smooth"></span></div>`
  return el
}

function setup() {
  board.insertAdjacentHTML('afterbegin', POLAROIDS.map(([id, name, x, y, r]) =>
    `<figure class="polaroid" style="left:${x}%;top:${y}%;--r:${r}deg;margin:0"><span class="pin"></span><img data-portrait="${id}" alt=""><figcaption class="cap">${name}</figcaption></figure>`).join(''))
  for (const n of RESTING) board.append(noteEl(...n))
  $('#bin-wires').innerHTML = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2
    return `<line x1="${50 + 29 * Math.cos(a)}" y1="${50 + 29 * Math.sin(a)}" x2="${50 + 46 * Math.cos(a)}" y2="${50 + 46 * Math.sin(a)}"/>`
  }).join('')
}

/* ---------------- tools ---------------- */

function place(tool, x, y, lift = 0) {
  tool.style.translate = `${x}px ${y - lift * rem() * 0.35}px`
  tool.style.setProperty('--lift', lift)
}
async function toolIn(tool, x, y) {
  const r = rem()
  place(tool, x, y, 0)
  await done(anim(tool, [{ translate: `${x + 12 * r}px ${y + 5 * r}px`, opacity: 0, '--lift': 1 }, { translate: `${x}px ${y}px`, opacity: 1, '--lift': 0 }], { duration: 340 }))
  tool.getAnimations().forEach((a) => a.cancel())
  tool.style.opacity = 1
}
async function toolOut(tool) {
  const r = rem()
  const [x, y] = tool.style.translate.split(' ').map(parseFloat)
  await done(anim(tool, [{ opacity: 1 }, { translate: `${x + 11 * r}px ${y - 4 * r}px`, opacity: 0, '--lift': 1 }], { duration: 300, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }))
  tool.getAnimations().forEach((a) => a.cancel())
  tool.style.opacity = 0
}

/** Handwriting: each letter is uncovered left to right while the tool's tip rides along it. */
async function write(container, tool, charMs) {
  const chars = [...container.querySelectorAll('.ch')]
  container.classList.add('is-unwritten')
  if (reduced) { container.classList.remove('is-unwritten'); return }
  const at = []
  let t = 0
  chars.forEach((c, i) => {
    at.push(t)
    t += charMs * (0.75 + 0.5 * hash(i, 3))
    if (c === c.parentElement.lastElementChild) t += charMs * 0.9
  })
  const len = charMs * 1.5
  const total = t + len
  const p0 = chars[0].getBoundingClientRect()
  await toolIn(tool, p0.left, p0.top + p0.height * 0.6)
  chars.forEach((c, i) => anim(c, [{ clipPath: 'inset(-40% 105% -40% -15%)' }, { clipPath: 'inset(-40% -15% -40% -15%)' }], { duration: len, delay: at[i], easing: 'linear' }))
  await new Promise((resolve) => {
    const start = performance.now()
    const tick = (now) => {
      const e = (now - start) * speed
      let i = 0
      while (i + 1 < chars.length && at[i + 1] <= e) i++
      const p = clamp((e - at[i]) / len)
      const r = chars[i].getBoundingClientRect()
      let x = r.left + r.width * p
      let y = r.top + r.height * (0.58 + 0.1 * Math.sin(p * 6.3 + i))
      let lift = 0
      const nextAt = at[i + 1]
      if (p >= 1 && nextAt !== undefined) {
        // between words: the tip lifts and travels to the next letter
        const n = chars[i + 1].getBoundingClientRect()
        const q = clamp((e - (at[i] + len)) / Math.max(1, nextAt - at[i] - len + len * 0.4))
        x = lerp(x, n.left, smooth(q)); y = lerp(y, n.top + n.height * 0.6, smooth(q)); lift = Math.sin(q * Math.PI) * 0.6
      }
      place(tool, x, y, lift)
      if (e < total) requestAnimationFrame(tick)
      else resolve()
    }
    requestAnimationFrame(tick)
  })
  await toolOut(tool)
  chars.forEach((c) => c.getAnimations().forEach((a) => a.cancel()))
  container.classList.remove('is-unwritten')
}

/* ---------------- post-it: write on the pad, peel, stick ---------------- */

async function addNote() {
  const slot = SLOTS.shift()
  if (!slot) return say('No more sample post-its: Reset to start over.')
  const [text, x, y, r] = slot
  const el = noteEl(text, x, y, r)
  const sheet = $('.note__sheet', el), shadow = $('.note__shadow', el), body = $('.note__text', el)
  board.append(el)
  if (reduced) { await done(anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 })); return }

  const B = board.getBoundingClientRect()
  const dx = ((PAD.x - x) / 100) * B.width, dy = ((PAD.y - y) / 100) * B.height
  const off = 16 * rem()
  const held = { translate: `calc(-50% + ${dx}px) calc(-50% + ${dy}px)`, rotate: '-5deg', scale: '1.12' }
  const pad = document.createElement('div')
  pad.className = 'pad'
  pad.style.cssText = `left:${PAD.x}%;top:${PAD.y}%`
  pad.innerHTML = '<i></i><i></i><i></i>'
  board.append(pad)
  el.classList.add('is-moving')
  body.classList.add('is-unwritten')
  anim(shadow, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 })
  anim(sheet, [{ '--curl': '0deg' }, { '--curl': '0deg' }], { duration: 1 })

  // 1. the pad slides in from the bottom edge of the board, top sheet already on it
  anim(pad, [{ translate: `-50% calc(-50% + ${off}px)` }, { translate: '-50% -50%' }], { duration: 460 })
  await done(anim(el, [{ ...held, translate: `calc(-50% + ${dx}px) calc(-50% + ${dy + off}px)` }, held], { duration: 460 }))

  // 2. the marker writes it
  await write(body, $('#marker'), 58)

  // 3. peel: the bottom edge comes up first, the glue strip lets go last
  anim(shadow, [{ opacity: 0, translate: '0 0.2rem', filter: 'blur(0.3rem)' }, { opacity: 0.5, translate: '0.5rem 1.1rem', filter: 'blur(0.7rem)' }], { duration: 300, easing: 'ease-in' })
  await done(anim(sheet, [{ '--curl': '0deg' }, { '--curl': '34deg' }], { duration: 320, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' }))

  // 4. carried across to its place, the sheet relaxing in the air; the pad leaves
  anim(pad, [{ translate: '-50% -50%' }, { translate: `-50% calc(-50% + ${off}px)` }], { duration: 520, delay: 120, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' })
    .finished.then(() => pad.remove(), () => pad.remove())
  const mid = { translate: `calc(-50% + ${dx * 0.45}px) calc(-50% + ${dy * 0.45 - 2.2 * rem()}px)`, rotate: `${(r - 5) / 2 + 2}deg`, scale: '1.1' }
  const near = { translate: '-50% -50%', rotate: `${r}deg`, scale: '1.04' }
  anim(sheet, [{ '--curl': '34deg' }, { '--curl': '16deg' }, { '--curl': '12deg' }], { duration: 660, easing: 'ease-out' })
  anim(shadow, [{ opacity: 0.5, translate: '0.5rem 1.1rem', filter: 'blur(0.7rem)' }, { opacity: 0.45, translate: '1rem 2rem', filter: 'blur(1rem)', offset: 0.5 }, { opacity: 0.7, translate: '0.4rem 0.8rem', filter: 'blur(0.55rem)' }], { duration: 660, easing: 'ease-in-out' })
  await done(anim(el, [held, { ...mid, offset: 0.5 }, near], { duration: 660, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }))

  // 5. stuck: the strip is pressed flat, the free edge flutters and settles into its resting curl
  anim($('.note__smooth', el), [{ opacity: 0, translate: '-100% 0' }, { opacity: 1, offset: 0.3 }, { opacity: 0, translate: '230% 0' }], { duration: 300, delay: 60, easing: 'ease-out' })
  anim(el, [near, { ...near, scale: '0.992' }, { ...near, scale: '1' }], { duration: 260, easing: 'ease-out' })
  anim(shadow, [{ opacity: 0.7, translate: '0.4rem 0.8rem', filter: 'blur(0.55rem)' }, { opacity: 1, translate: '0 0.22rem', filter: 'blur(0.32rem)' }], { duration: 300, easing: 'ease-out' })
  await done(anim(sheet, [{ '--curl': '12deg' }, { '--curl': '-1deg', offset: 0.3 }, { '--curl': '7deg', offset: 0.6 }, { '--curl': '3deg', offset: 0.82 }, { '--curl': '4deg' }], { duration: 720, easing: 'ease-out' }))
  ;[el, sheet, shadow, $('.note__smooth', el)].forEach((n) => n.getAnimations().forEach((a) => a.cancel()))
  el.classList.remove('is-moving')
}

/* ---------------- throw away: the shared paper simulation ---------------- */

const N = 16
const PH = { peel: 420, lift: 260, crumple: 720, toss: 620, drop: 420 }
const LIGHT = (() => { const v = [-0.35, -0.55, 0.76], m = Math.hypot(...v); return v.map((c) => c / m) })()

class Paper {
  constructor(o) {
    Object.assign(this, o)
    const { W, H } = o
    this.total = PH.peel + PH.lift + PH.crumple + PH.toss + PH.drop
    this.zl = 0.1 * o.bh
    this.f = 1.6 * o.bh
    // peel from the bottom-right corner up toward the glue strip
    const d = [0.32, 1], m = Math.hypot(...d)
    this.dir = [d[0] / m, d[1] / m]
    const s = [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]].map(([x, y]) => x * this.dir[0] + y * this.dir[1])
    this.smin = Math.min(...s); this.smax = Math.max(...s)
    this.v = []
    const seed = Math.random() * 100
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, fx = (u - 0.5) * W, fy = (v - 0.5) * H
      const rn = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2
      this.v.push({
        u, v, fx, fy, rn, ang: Math.atan2(fy, fx),
        jit: 0.7 + 0.6 * vnoise(i * 0.45, j * 0.45, seed) + 0.18 * (hash(i, j, seed) - 0.5),
        w: [hash(i, j, seed + 1) - 0.5, hash(i, j, seed + 2) - 0.5, hash(i, j, seed + 3) - 0.5],
      })
    }
    this.out = new Float32Array(this.v.length * 3)
  }
  curl(p, vx, out) {
    const { dir } = this, rc = 0.32 * this.H
    const s = vx.fx * dir[0] + vx.fy * dir[1]
    const front = this.smax - p * (this.smax - this.smin) * 0.82
    const d = Math.max(0, s - front), phi = d / rc
    out[0] = vx.fx - dir[0] * d + dir[0] * rc * Math.sin(phi)
    out[1] = vx.fy - dir[1] * d + dir[1] * rc * Math.sin(phi)
    out[2] = rc * (1 - Math.cos(phi))
  }
  /** Board-space positions (x, y down, z toward the viewer) already in perspective, plus what the renderers need. */
  at(ms) {
    const { W, H, bh } = this
    let t = ms
    const peel = clamp(t / PH.peel); t -= PH.peel
    const lift = clamp(t / PH.lift); t -= PH.lift
    const crum = clamp(t / PH.crumple); t -= PH.crumple
    const toss = clamp(t / PH.toss); t -= PH.toss
    const drop = clamp(t / PH.drop)
    const phase = drop > 0 ? 'drop' : toss > 0 ? 'toss' : crum > 0 ? 'crumple' : lift > 0 ? 'lift' : 'peel'

    // rigid motion of the whole sheet
    const le = outCubic(lift), ce = inOut(crum)
    let cx = this.cx, cy = this.cy - 0.05 * H * le - 0.04 * H * ce, cz = this.zl * le
    let rx = -0.12 * le + 1.5 * ce + 6.5 * toss + 2 * drop
    let ry = 0.9 * ce + 4.2 * toss + 1.2 * drop
    let rz = this.r0 + 0.12 * le + 0.6 * ce + 2.6 * toss + 0.8 * drop
    if (toss > 0) {
      const p0x = this.cx, p0y = this.cy - 0.09 * H, p2x = this.binX, p2y = this.binY
      const p1x = (p0x + p2x) / 2, p1y = Math.min(p0y, p2y) - 0.3 * bh
      const q = toss, a = (1 - q) * (1 - q), b = 2 * (1 - q) * q, c = q * q
      cx = a * p0x + b * p1x + c * p2x; cy = a * p0y + b * p1y + c * p2y
      cz = this.zl + 0.24 * bh * Math.sin(Math.PI * q)
    }
    if (drop > 0) {
      cx = this.binX; cy = this.binY
      const g = drop < 0.78 ? Math.pow(drop / 0.78, 2) : 1 - 0.06 * Math.sin(((drop - 0.78) / 0.22) * Math.PI)
      cz = lerp(this.zl, -0.55 * bh, g)
    }
    const cX = Math.cos(rx), sX = Math.sin(rx), cY = Math.cos(ry), sY = Math.sin(ry), cZ = Math.cos(rz), sZ = Math.sin(rz)

    const a = [0, 0, 0], b = [0, 0, 0]
    const R = 0.15 * W
    for (let k = 0; k < this.v.length; k++) {
      const vx = this.v[k]
      // local deformation
      this.curl(lift > 0 ? 1 : peel, vx, a)
      let x = a[0], y = a[1], z = a[2]
      if (lift > 0) {
        // held loosely: the curl relaxes into a soft bow
        const bow = 0.12 * H * (1 - Math.pow(2 * vx.u - 1, 2)) + 0.1 * H * vx.v * vx.v
        x = lerp(x, vx.fx, smooth(lift)); y = lerp(y, vx.fy, smooth(lift)); z = lerp(z, bow, smooth(lift))
      }
      if (crum > 0) {
        const delay = 0.42 * (1 - vx.rn), cv = clamp((crum - delay) / (1 - delay)), e = inOut(cv)
        const th = vx.rn * Math.PI * 0.94, r = R * vx.jit
        b[0] = r * Math.sin(th) * Math.cos(vx.ang); b[1] = r * Math.sin(th) * Math.sin(vx.ang); b[2] = r * Math.cos(th)
        const wr = 0.11 * W * Math.sin(Math.PI * cv)
        x = lerp(x, b[0], e) + vx.w[0] * wr; y = lerp(y, b[1], e) + vx.w[1] * wr; z = lerp(z, b[2], e) + vx.w[2] * wr * 1.4
      }
      // rotate: x, then y, then z
      let y1 = y * cX - z * sX, z1 = y * sX + z * cX
      let x2 = x * cY + z1 * sY, z2 = -x * sY + z1 * cY
      let x3 = x2 * cZ - y1 * sZ, y3 = x2 * sZ + y1 * cZ
      const wz = cz + z2
      const k2 = this.f / (this.f - wz)
      // projected around the paper's own centre: no parallax, so it lands where the basket is drawn
      this.out[k * 3] = cx + x3 * k2
      this.out[k * 3 + 1] = cy + y3 * k2
      this.out[k * 3 + 2] = wz
    }
    const dark = drop > 0 ? 0.55 * smooth(clamp(drop * 1.3)) : 0
    const shadow = phase === 'peel' || phase === 'lift' || phase === 'crumple' ? 1 : phase === 'toss' ? 1 - toss : 0
    return { pos: this.out, phase, dark, shadow, drop }
  }
}

function sheetTexture(sheet, withText) {
  const W = sheet.offsetWidth, H = sheet.offsetHeight, s = Math.min(3, (devicePixelRatio || 1) * 1.5)
  const c = document.createElement('canvas')
  c.width = Math.round(W * s); c.height = Math.round(H * s)
  const g = c.getContext('2d')
  g.scale(s, s)
  const grd = g.createLinearGradient(0, 0, W * 0.1, H)
  if (withText) { grd.addColorStop(0, '#f7e478'); grd.addColorStop(0.46, '#f1d964'); grd.addColorStop(1, '#e6ca50') }
  else { grd.addColorStop(0, '#eed65f'); grd.addColorStop(1, '#e2c64c') }
  g.fillStyle = grd
  g.fillRect(0, 0, W, H)
  for (let k = 0; k < 2200; k++) { g.fillStyle = `rgba(110,80,0,${Math.random() * 0.07})`; g.fillRect(Math.random() * W, Math.random() * H, 0.7, 0.7) }
  if (!withText) return c
  const strip = 0.85 * rem()
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, W, strip)
  g.fillStyle = 'rgba(120,90,0,0.10)'; g.fillRect(0, strip, W, 1)
  const body = $('.note__text', sheet), cs = getComputedStyle(body)
  g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  g.fillStyle = 'rgba(17,17,17,0.93)'
  g.textBaseline = 'alphabetic'
  const m = g.measureText('Hg'), asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent
  for (const w of body.querySelectorAll('.w')) {
    g.fillText(w.textContent, w.offsetLeft, w.offsetTop + (w.offsetHeight - (asc + desc)) / 2 + asc)
  }
  return c
}

/* ---------------- renderer A: Canvas 2D textured mesh ---------------- */

class Canvas2D {
  constructor(canvas, front, back) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.front = front; this.back = back
    this.dpr = Math.min(2, devicePixelRatio || 1)
    const r = canvas.getBoundingClientRect()
    canvas.width = Math.round(r.width * this.dpr); canvas.height = Math.round(r.height * this.dpr)
    this.tris = []
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1
      this.tris.push([a, b, c], [b, d, c])
    }
    this.depth = new Float32Array(this.tris.length)
    this.order = this.tris.map((_, i) => i)
  }
  draw(f, uv) {
    const { g, dpr, tris, depth, order } = this
    const P = f.pos
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, this.c.width, this.c.height)
    // contact shadow: the outline thrown onto the felt along the light, softer as it rises
    if (f.shadow > 0.01) {
      let zMean = 0
      for (let k = 2; k < P.length; k += 3) zMean += P[k]
      zMean /= P.length / 3
      g.save()
      g.filter = `blur(${(3 + zMean * 0.09) * dpr}px)`
      g.fillStyle = `rgba(0,0,0,${0.5 * f.shadow * clamp(1 - zMean / 260)})`
      g.beginPath()
      const ring = []
      for (let i = 0; i <= N; i++) ring.push(i)
      for (let j = 1; j <= N; j++) ring.push(j * (N + 1) + N)
      for (let i = N - 1; i >= 0; i--) ring.push(N * (N + 1) + i)
      for (let j = N - 1; j > 0; j--) ring.push(j * (N + 1))
      ring.forEach((k, n) => {
        const z = Math.max(0, P[k * 3 + 2]) + 3
        const x = (P[k * 3] + z * 0.32) * dpr, y = (P[k * 3 + 1] + z * 0.62) * dpr
        n ? g.lineTo(x, y) : g.moveTo(x, y)
      })
      g.fill()
      g.restore()
    }
    for (let t = 0; t < tris.length; t++) { const [a, b, c] = tris[t]; depth[t] = P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2] }
    order.sort((x, y) => depth[x] - depth[y])
    const fw = this.front.width, fh = this.front.height
    for (const t of order) {
      const [a, b, c] = tris[t]
      const x0 = P[a * 3], y0 = P[a * 3 + 1], z0 = P[a * 3 + 2]
      const x1 = P[b * 3], y1 = P[b * 3 + 1], z1 = P[b * 3 + 2]
      const x2 = P[c * 3], y2 = P[c * 3 + 1], z2 = P[c * 3 + 2]
      let nx = (y1 - y0) * (z2 - z0) - (z1 - z0) * (y2 - y0)
      let ny = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0)
      let nz = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
      const len = Math.hypot(nx, ny, nz) || 1
      const facing = nz > 0
      if (!facing) { nx = -nx; ny = -ny; nz = -nz }
      const diff = Math.max(0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / len)
      const k = 1 + 0.95 * (diff - 0.76) - f.dark
      const img = facing ? this.front : this.back
      // the triangle, grown by a hair so neighbours overlap instead of leaving seams
      const mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3, grow = 0.6 / dpr
      const ex = (x, y) => { const dx = x - mx, dy = y - my, l = Math.hypot(dx, dy) || 1; return [(x + (dx / l) * grow) * dpr, (y + (dy / l) * grow) * dpr] }
      const e0 = ex(x0, y0), e1 = ex(x1, y1), e2 = ex(x2, y2)
      g.save()
      g.beginPath(); g.moveTo(...e0); g.lineTo(...e1); g.lineTo(...e2); g.closePath(); g.clip()
      const s0x = uv[a * 2] * fw, s0y = uv[a * 2 + 1] * fh, s1x = uv[b * 2] * fw, s1y = uv[b * 2 + 1] * fh, s2x = uv[c * 2] * fw, s2y = uv[c * 2 + 1] * fh
      const det = (s1x - s0x) * (s2y - s0y) - (s2x - s0x) * (s1y - s0y)
      const d1x = (x1 - x0) * dpr, d1y = (y1 - y0) * dpr, d2x = (x2 - x0) * dpr, d2y = (y2 - y0) * dpr
      const A = (d1x * (s2y - s0y) - d2x * (s1y - s0y)) / det, Bv = (d1y * (s2y - s0y) - d2y * (s1y - s0y)) / det
      const C = (d2x * (s1x - s0x) - d1x * (s2x - s0x)) / det, D = (d2y * (s1x - s0x) - d1y * (s2x - s0x)) / det
      g.setTransform(A, Bv, C, D, x0 * dpr - A * s0x - C * s0y, y0 * dpr - Bv * s0x - D * s0y)
      g.drawImage(img, 0, 0)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.fillStyle = k < 1 ? `rgba(30,20,0,${Math.min(0.85, 1 - k)})` : `rgba(255,252,235,${Math.min(0.3, (k - 1) * 0.7)})`
      g.fill()
      g.restore()
    }
  }
  clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.c.width, this.c.height) }
}

/* ---------------- renderer B: WebGL via three.js ---------------- */

let THREE, threeInfo
async function loadThree() {
  if (THREE) return
  const t0 = performance.now()
  say('Loading three.js from jsDelivr…')
  THREE = await import('three')
  const ms = Math.round(performance.now() - t0)
  const bytes = performance.getEntriesByType('resource').filter((e) => e.name.includes('three')).reduce((s, e) => s + (e.transferSize || e.encodedBodySize || 0), 0)
  threeInfo = `three.js r${THREE.REVISION}: ${bytes ? Math.round(bytes / 1024) + ' KB over the wire' : 'size n/a'}, loaded in ${ms} ms`
}

class GL3D {
  constructor(canvas, front, back, bw, bh) {
    const T = THREE
    this.bw = bw; this.bh = bh
    this.r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1))
    this.r.setSize(bw, bh, false)
    this.r.shadowMap.enabled = true
    this.r.shadowMap.type = T.VSMShadowMap
    this.scene = new T.Scene()
    this.cam = new T.OrthographicCamera(-bw / 2, bw / 2, bh / 2, -bh / 2, 1, bh * 4)
    this.cam.position.set(0, 0, bh * 2)
    const n = (N + 1) * (N + 1)
    this.geo = new T.BufferGeometry()
    this.posAttr = new T.BufferAttribute(new Float32Array(n * 3), 3)
    this.posAttr.setUsage(T.DynamicDrawUsage)
    this.geo.setAttribute('position', this.posAttr)
    const uv = new Float32Array(n * 2)
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = j * (N + 1) + i; uv[k * 2] = i / N; uv[k * 2 + 1] = 1 - j / N }
    this.geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
    const idx = []
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1
      idx.push(a, c, b, b, c, d)
    }
    this.geo.setIndex(idx)
    const tex = (cv) => { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t }
    this.matF = new T.MeshStandardMaterial({ map: tex(front), roughness: 0.9, metalness: 0, flatShading: true, side: T.FrontSide })
    this.matB = new T.MeshStandardMaterial({ map: tex(back), roughness: 0.9, metalness: 0, flatShading: true, side: T.BackSide })
    for (const m of [this.matF, this.matB]) {
      const mesh = new T.Mesh(this.geo, m)
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false
      this.scene.add(mesh)
    }
    this.scene.add(new T.AmbientLight(0xffffff, 1.45))
    const sun = new T.DirectionalLight(0xffffff, 2.25)
    sun.position.set(-0.35 * bh * 2, 0.55 * bh * 2, 0.76 * bh * 2)
    sun.castShadow = true
    Object.assign(sun.shadow.camera, { left: -bw, right: bw, top: bh, bottom: -bh, near: 1, far: bh * 6 })
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.radius = 14
    sun.shadow.blurSamples = 16
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 1.2
    this.scene.add(sun)
    const floor = new T.Mesh(new T.PlaneGeometry(bw * 1.2, bh * 1.2), new T.ShadowMaterial({ opacity: 0.34, depthWrite: false }))
    floor.position.z = -2
    floor.receiveShadow = true
    this.floor = floor
    this.scene.add(floor)
  }
  draw(f) {
    const P = f.pos, A = this.posAttr.array
    for (let k = 0; k < P.length; k += 3) { A[k] = P[k] - this.bw / 2; A[k + 1] = -(P[k + 1] - this.bh / 2); A[k + 2] = P[k + 2] }
    this.posAttr.needsUpdate = true
    const lum = 1 - f.dark
    this.matF.color.setScalar(lum); this.matB.color.setScalar(lum)
    this.floor.material.opacity = 0.34 * f.shadow
    this.r.render(this.scene, this.cam)
  }
  clear() { this.r.clear(); this.r.dispose(); this.geo.dispose(); this.matF.map.dispose(); this.matB.map.dispose() }
}

async function throwAway(kind) {
  const el = [...board.querySelectorAll('.note')].at(-1)
  if (!el) return say('The board is empty: add a post-it or Reset.')
  if (reduced) { await done(anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 })); el.remove(); return }
  if (kind === '3d') await loadThree()
  const sheet = $('.note__sheet', el)
  const B = board.getBoundingClientRect()
  const paper = new Paper({
    W: sheet.offsetWidth, H: sheet.offsetHeight, cx: el.offsetLeft, cy: el.offsetTop,
    r0: (parseFloat(el.style.getPropertyValue('--r')) * Math.PI) / 180,
    binX: bin.offsetLeft + bin.offsetWidth / 2, binY: bin.offsetTop + bin.offsetHeight / 2, bw: B.width, bh: B.height,
  })
  const uv = new Float32Array(paper.v.length * 2)
  paper.v.forEach((v, k) => { uv[k * 2] = v.u; uv[k * 2 + 1] = v.v })
  const front = sheetTexture(sheet, true), back = sheetTexture(sheet, false)
  const canvas = $(kind === '3d' ? '#fx3d' : '#fx2d')
  const ren = kind === '3d' ? new GL3D(canvas, front, back, B.width, B.height) : new Canvas2D(canvas, front, back)
  ren.draw(paper.at(0), uv)
  el.style.visibility = 'hidden'
  const times = []
  let last = performance.now(), sim = 0, hit = false
  await new Promise((resolve) => {
    const tick = (now) => {
      sim += (now - last) * speed
      last = now
      const f = paper.at(Math.min(sim, paper.total))
      bin.classList.toggle('is-over', f.phase === 'drop')
      if (f.drop > 0.78 && !hit) { hit = true; bin.classList.remove('is-hit'); void bin.offsetWidth; bin.classList.add('is-hit') }
      const t0 = performance.now()
      ren.draw(f, uv)
      times.push(performance.now() - t0)
      if (sim < paper.total + 260 * speed) requestAnimationFrame(tick)
      else resolve()
    }
    requestAnimationFrame(tick)
  })
  ren.clear()
  bin.classList.remove('is-over')
  el.remove()
  const avg = times.reduce((s, x) => s + x, 0) / times.length
  const worst = Math.max(...times)
  say(`${kind === '3d' ? 'WebGL' : 'Canvas 2D'}: ${avg.toFixed(1)} ms per frame on average, worst ${worst.toFixed(1)} ms (${times.length} frames)${kind === '3d' ? ' · ' + threeInfo : ' · no dependency'}`)
}

/* ---------------- notebook: erase, then write ---------------- */

const crumbs = $('#crumbs'), book = $('#book')

async function erase(li) {
  const span = $('.para__text', li)
  if (!span.querySelector('.ch')) span.innerHTML = words(span.textContent)
  const chars = [...span.querySelectorAll('.ch')].map((el) => ({ el, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, rub: 0 }))
  if (reduced) { await done(anim(span, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 })); return }
  const ys = [...new Set(chars.map((c) => c.y))].sort((a, b) => a - b)
  const r = rem()
  const lines = ys.map((y, k) => {
    const on = chars.filter((c) => c.y === y)
    const x0 = Math.min(...on.map((c) => c.x)) - 0.3 * r, x1 = Math.max(...on.map((c) => c.x + c.w)) + 0.3 * r
    return { on, y: y + on[0].h * 0.55, from: k % 2 ? x1 : x0, to: k % 2 ? x0 : x1 }
  })
  const S = span.getBoundingClientRect(), Bk = book.getBoundingClientRect()
  const eraser = $('#eraser')
  await toolIn(eraser, S.left + lines[0].from, S.top + lines[0].y)
  const v = 17 * r, A = 1.0 * r, hz = 7, cw = 1.25 * r
  const legs = lines.map((l) => Math.abs(l.to - l.from) / v * 1000)
  const total = legs.reduce((s, x) => s + x, 0)
  let last = performance.now(), e = 0, spawn = 0
  await new Promise((resolve) => {
    const tick = (now) => {
      const dt = (now - last) * speed
      last = now; e += dt
      let k = 0, acc = 0
      while (k < legs.length - 1 && e > acc + legs[k]) { acc += legs[k]; k++ }
      const l = lines[k], q = clamp((e - acc) / legs[k])
      const osc = Math.sin((e / 1000) * hz * Math.PI * 2)
      const ex = lerp(l.from, l.to, q) + A * osc
      const ey = l.y + 0.12 * r * Math.sin((e / 1000) * hz * Math.PI + k)
      eraser.style.setProperty('--tilt', `${-14 + 3 * osc}deg`)
      place(eraser, S.left + ex, S.top + ey)
      for (const c of l.on) {
        if (Math.abs(ex - (c.x + c.w / 2)) < cw / 2 + c.w / 2) {
          c.rub += dt / 120
          c.el.style.opacity = 1 - 0.94 * Math.min(1, c.rub)
        }
      }
      spawn += dt
      if (spawn > 34 && crumbs.childElementCount < 46) {
        spawn = 0
        const cr = document.createElement('i')
        cr.className = 'crumb'
        const size = (0.12 + Math.random() * 0.2) * r
        cr.style.cssText = `left:${S.left - Bk.left + ex + (Math.random() - 0.5) * 0.8 * r}px;top:${S.top - Bk.top + ey + (Math.random() - 0.2) * 0.6 * r}px;--s:${size}px;--c:${Math.random() < 0.6 ? '#cf948c' : '#9b8783'};rotate:${Math.random() * 180}deg`
        crumbs.append(cr)
      }
      if (e < total) requestAnimationFrame(tick)
      else resolve()
    }
    requestAnimationFrame(tick)
  })
  // finish: anything barely touched is rubbed out, a faint smear of graphite stays on the paper
  for (const c of chars) c.el.style.opacity = Math.min(parseFloat(c.el.style.opacity || 1), 0.06 + 0.06 * hash(c.x, c.y))
  for (const l of lines) {
    const sm = document.createElement('i')
    sm.className = 'smear'
    const x0 = Math.min(l.from, l.to)
    sm.style.cssText = `left:${S.left - Bk.left + x0}px;top:${S.top - Bk.top + l.y - 0.6 * r}px;width:${Math.abs(l.to - l.from)}px;height:${1.1 * r}px`
    crumbs.append(sm)
    anim(sm, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
  }
  await toolOut(eraser)
  // the crumbs are brushed off the page, left to right
  const bits = [...crumbs.querySelectorAll('.crumb')]
  const minX = Math.min(...bits.map((b) => parseFloat(b.style.left)))
  await Promise.all(bits.map((b) => done(anim(b, [{ translate: '0 0', opacity: 1 }, { translate: `${(3 + Math.random() * 4) * r}px ${(0.6 + Math.random() * 1.6) * r}px`, opacity: 0 }],
    { duration: 380, delay: ((parseFloat(b.style.left) - minX) / r) * 18, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' })).then(() => b.remove())))
}

async function editLine() {
  const li = $('#lines li[data-alt]')
  if (!li) return say('Reset to edit again.')
  const next = li.dataset.alt
  li.dataset.alt = $('.para__text', li).textContent
  await erase(li)
  const span = $('.para__text', li)
  const ghost = span.cloneNode(true)
  ghost.className = 'para__ghost'
  ghost.setAttribute('aria-hidden', 'true')
  li.append(ghost)
  span.innerHTML = words(next)
  span.style.opacity = ''
  await write(span, $('#pencil'), 46)
  crumbs.querySelectorAll('.smear').forEach((s) => anim(s, [{ opacity: 1 }, { opacity: 0.35 }], { duration: 5000, easing: 'linear' }))
}

async function removeLine() {
  const li = [...$('#lines').children].at(-1)
  if (!li) return say('The notebook is empty: Reset to start over.')
  await erase(li)
  crumbs.querySelectorAll('.smear').forEach((s) => anim(s, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).finished.then(() => s.remove(), () => {}))
  const h = li.offsetHeight
  await done(anim(li, [{ height: `${h}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: reduced ? 1 : 420, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }))
  li.remove()
}

/* ---------------- mock bar ---------------- */

function say(text) { perfEl.textContent = text }
const ACTS = { add: addNote, throw2d: () => throwAway('2d'), throw3d: () => throwAway('3d'), edit: editLine, remove: removeLine, reset: () => location.reload() }
document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
  if (busy) return
  busy = true
  document.querySelectorAll('[data-act]').forEach((x) => { if (x.dataset.act !== 'reset') x.disabled = true })
  try { await ACTS[b.dataset.act]() } catch (err) { say(`Error: ${err.message}`); console.error(err) }
  busy = false
  document.querySelectorAll('[data-act]').forEach((x) => { x.disabled = false })
}))
document.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
  const on = b.getAttribute('aria-pressed') !== 'true'
  b.setAttribute('aria-pressed', String(on))
  if (b.dataset.toggle === 'slow') speed = on ? 0.25 : 1
  else { reduced = on; document.body.dataset.reduced = on ? 'on' : 'off' }
}))
if (reduced) { $('[data-toggle="reduced"]').setAttribute('aria-pressed', 'true'); document.body.dataset.reduced = 'on' }
Object.assign(window, { __mock: { addNote, throwAway, editLine, removeLine, setSpeed: (s) => { speed = s } } })

setup()
fillPortraits(board)
