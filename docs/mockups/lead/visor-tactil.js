/* Mockup behaviour for visor-tactil.html: pinch, drag with a short glide, double tap, wheel and keys.
   The point under the fingers (or the centre, for the buttons) always stays where it is. */
(() => {
  const $ = (id) => document.getElementById(id)
  const dialog = document.querySelector('.visor'), stage = $('v-stage'), img = $('v-img')
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const v = { x: 0, y: 0, s: 1, fit: 1, max: 4, ok: false }
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
  let raf = 0
  let goal // where a running glide ends, so quick presses add up

  /** Keeps the document inside the stage: centred when it is smaller, edge to edge when it is larger. */
  const settle = (t) => {
    const w = img.naturalWidth * t.s, h = img.naturalHeight * t.s, W = stage.clientWidth, H = stage.clientHeight
    t.x = w <= W ? (W - w) / 2 : clamp(t.x, W - w, 0)
    t.y = h <= H ? (H - h) / 2 : clamp(t.y, H - h, 0)
    return t
  }
  const paint = () => {
    img.style.width = `${img.naturalWidth * v.s}px`
    img.style.transform = `translate(${v.x}px, ${v.y}px)`
    $('v-pct').textContent = v.ok ? `${Math.round((v.s / v.fit) * 100)}%` : '–'
    $('v-out').disabled = $('v-fit').disabled = !v.ok || v.s <= v.fit * 1.001
    $('v-in').disabled = !v.ok || v.s >= v.max * 0.999
    stage.classList.toggle('can-pan', v.ok && v.s > v.fit * 1.001)
  }
  const at = (s, px, py) => {
    const n = clamp(s, v.fit, v.max), k = n / v.s
    return settle({ s: n, x: px - (px - v.x) * k, y: py - (py - v.y) * k })
  }
  const stop = () => { cancelAnimationFrame(raf); goal = undefined }
  const glideTo = (t) => {
    stop()
    if (calm.matches) { Object.assign(v, t); return paint() }
    goal = t
    const from = { ...v }, t0 = performance.now()
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 220), e = 1 - (1 - p) ** 4
      for (const k of ['x', 'y', 's']) v[k] = from[k] + (t[k] - from[k]) * e
      paint()
      if (p < 1) raf = requestAnimationFrame(step)
      else goal = undefined
    }
    raf = requestAnimationFrame(step)
  }
  const measure = (reset) => {
    if (!v.ok) return paint()
    const keep = v.s / v.fit, W = stage.clientWidth, H = stage.clientHeight
    v.fit = Math.min(W / img.naturalWidth, H / img.naturalHeight)
    // At least 4x, and always enough to make a very tall receipt three times the width of the screen.
    v.max = Math.max(v.fit * 4, (W / img.naturalWidth) * 3)
    v.s = reset ? v.fit : clamp(v.fit * keep, v.fit, v.max)
    settle(v); paint()
  }
  const button = (f) => {
    if (goal) Object.assign(v, goal)
    glideTo(at(v.s * f, stage.clientWidth / 2, stage.clientHeight / 2))
  }
  $('v-in').onclick = () => button(1.5)
  $('v-out').onclick = () => button(1 / 1.5)
  $('v-fit').onclick = () => glideTo(at(v.fit, 0, 0))

  /* fingers and mouse */
  const down = new Map()
  let last, tap, speed = { x: 0, y: 0, t: 0 }, moved = 0
  const local = (e) => { const b = stage.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
  const grip = () => {
    const p = [...down.values()]
    const [a, b = a] = p
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: p.length > 1 ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
  }
  stage.addEventListener('pointerdown', (e) => {
    if (!v.ok || e.button || down.size === 2) return
    stop()
    stage.setPointerCapture(e.pointerId)
    down.set(e.pointerId, local(e))
    if (down.size === 1) moved = 0
    else moved = 99 // two fingers are never a tap
    last = grip(); speed = { x: 0, y: 0, t: e.timeStamp }
    stage.classList.add('is-down')
  })
  stage.addEventListener('pointermove', (e) => {
    if (!down.has(e.pointerId)) return
    down.set(e.pointerId, local(e))
    const g = grip(), dx = g.x - last.x, dy = g.y - last.y
    moved += Math.hypot(dx, dy)
    if (g.d && last.d) Object.assign(v, at(v.s * (g.d / last.d), last.x, last.y))
    v.x += dx; v.y += dy
    settle(v); paint()
    const dt = Math.max(1, e.timeStamp - speed.t)
    speed = { x: 0.7 * (dx / dt) + 0.3 * speed.x, y: 0.7 * (dy / dt) + 0.3 * speed.y, t: e.timeStamp }
    last = g
  })
  const lift = (e) => {
    if (!down.delete(e.pointerId)) return
    if (down.size) { last = grip(); return } // one finger left: carry on dragging without a jump
    stage.classList.remove('is-down')
    if (e.type !== 'pointerup') { tap = undefined; return }
    const p = local(e)
    if (moved < 10) {
      const twice = tap && e.timeStamp - tap.t < 320 && Math.hypot(p.x - tap.x, p.y - tap.y) < 32
      tap = twice ? undefined : { ...p, t: e.timeStamp }
      if (twice) glideTo(v.s > v.fit * 1.05 ? at(v.fit, 0, 0) : at(Math.max(v.fit * 2.5, stage.clientWidth / img.naturalWidth), p.x, p.y))
      return
    }
    tap = undefined
    if (e.timeStamp - speed.t > 60 || calm.matches) return
    let { x, y } = speed, t = performance.now()
    const slide = (now) => {
      const dt = now - t; t = now
      v.x += x * dt; v.y += y * dt; settle(v); paint()
      const f = Math.exp(-dt / 180); x *= f; y *= f
      if (Math.hypot(x, y) > 0.02) raf = requestAnimationFrame(slide)
    }
    raf = requestAnimationFrame(slide)
  }
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(n, lift)

  /* laptop: trackpad pinch (ctrl+wheel) zooms, two-finger scroll pans */
  stage.addEventListener('wheel', (e) => {
    e.preventDefault()
    if (!v.ok) return
    stop()
    const p = local(e)
    if (e.ctrlKey || e.metaKey) Object.assign(v, at(v.s * Math.exp(-e.deltaY / 120), p.x, p.y))
    else { v.x -= e.deltaX; v.y -= e.deltaY; settle(v) }
    paint()
  }, { passive: false })
  // Safari's own pinch events would magnify the page from the bars too.
  for (const n of ['gesturestart', 'gesturechange']) dialog.addEventListener(n, (e) => e.preventDefault())
  stage.addEventListener('keydown', (e) => {
    const pan = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key]
    if (pan) glideTo(settle({ s: v.s, x: v.x + pan[0], y: v.y + pan[1] }))
    else if (e.key === '+') button(1.5)
    else if (e.key === '-') button(1 / 1.5)
    else if (e.key === '0') $('v-fit').click()
    else return
    e.preventDefault()
  })

  new ResizeObserver(() => { if (dialog.open) { stop(); measure(false) } }).observe(stage)
  document.addEventListener('click', async (e) => {
    const card = e.target.closest('.doc')
    if (!card) return
    const i = parseInt(card.querySelector('.doc__tab').textContent.replace(/\D/g, ''), 10) - 1
    const [, name, src] = DOCS[i]
    $('v-doc').textContent = `Doc ${String(i + 1).padStart(2, '0')}`
    $('v-name').textContent = name
    v.ok = Boolean(src)
    img.hidden = !src; $('v-broken').hidden = Boolean(src)
    if (src) { img.alt = name; img.src = src; await img.decode() }
    stop(); down.clear()
    dialog.showModal(); stage.focus({ preventScroll: true })
    measure(true)
  })
  $('v-close').onclick = () => dialog.close()
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close() })
})()
