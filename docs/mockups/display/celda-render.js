/* Units: 1 = 1% of the print's width. x right, y down, z towards the room. */
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const P = Float32Array.from({ length: 65536 }, rnd)
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  const X = xi & 255, Y = (yi & 255) << 8, X1 = (xi + 1) & 255, Y1 = ((yi + 1) & 255) << 8
  return mix(mix(P[Y | X], P[Y | X1], a), mix(P[Y1 | X], P[Y1 | X1], a), b)
}
function fbm(x, y, o) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1 } return s / n }
const sdBox = (x, y, cx, cy, hw, hh, r) => { const dx = Math.abs(x - cx) - hw + r, dy = Math.abs(y - cy) - hh + r; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r }
/** A slab with a rounded edge: its height at a distance `d` inside its outline. */
const slab = (d, top, bevel) => { const k = 1 - Math.min(d / bevel, 1); return top - bevel * (1 - Math.sqrt(1 - k * k)) }

const NONE = -99
const PAINT = 1, BRASS = 2, HOLE = 3, STEEL = 4, ENAMEL = 5, PAPER = 6

/* ---------- geometry ---------- */
const BARS = [16, 32, 48, 64, 80, 96]
const RIVETS = [[3.6, 3.6], [108.4, 3.6], [3.6, 133.9], [108.4, 133.9], [3.6, 34], [3.6, 81.5], [108.4, 81.5], [3.6, 108], [108.4, 108]]
const LOCK = { x: 103, y: 56, w: 9, h: 14 }
function doorAt(x, y, out) {
  let z = NONE, m = 0
  const put = (h, id) => { if (h > z) { z = h; m = id } }
  // bars: round, never quite straight
  if (y > 3 && y < 134.5) for (let i = 0; i < 6; i++) {
    const d = x - (BARS[i] + (noise(i * 9.7, y * 0.035) - 0.5) * 0.7), r = 2.25 + (noise(i * 5.1 + 40, y * 0.3) - 0.5) * 0.12
    if (Math.abs(d) < r) put(1.2 + Math.sqrt(r * r - d * d), PAINT)
    // weld beads where the bar meets the rails
    for (const [wy, s] of [[7.2, 1], [130.3, -1], [78.3, -1], [84.7, 1]]) {
      const q = Math.hypot(d / 3.3, (y - wy - s * 0.3) / 1.15) + (fbm(x * 1.1 + i, y * 1.1, 2) - 0.5) * 0.5
      if (q < 1) put(2.2 + 1.5 * Math.sqrt(1 - q * q) + Math.sin(x * 4.2) * 0.12, PAINT)
    }
  }
  // crossbar: flat bar in front of the rods
  let d = -sdBox(x, y, 56, 81.5, 53, 3.1, 0.3)
  if (d > 0) put(slab(d, 4.3, 0.7), PAINT)
  // frame: stiles, then rails over them
  d = Math.max(-sdBox(x, y, 3.6, 68.75, 3.6, 68.75, 0.6), -sdBox(x, y, 108.4, 68.75, 3.6, 68.75, 0.6))
  if (d > 0) put(slab(d, 4.9, 0.8), PAINT)
  d = Math.max(-sdBox(x, y, 56, 3.6, 56, 3.6, 0.6), -sdBox(x, y, 56, 133.9, 56, 3.6, 0.6))
  if (d > 0) put(slab(d, 5.5, 0.8), PAINT)
  for (const [rx, ry] of RIVETS) { const q = Math.hypot(x - rx, y - ry) / 1.5; if (q < 1) put(5.2 + 1.35 * Math.sqrt(1 - q * q), PAINT) }
  // the lock: a thick case, four bolts, a brass keyhole plate
  d = -sdBox(x, y, LOCK.x, LOCK.y, LOCK.w, LOCK.h, 1)
  if (d > 0) put(slab(d, 8.6, 1.1), PAINT)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const bx = x - LOCK.x - sx * 6.4, by = y - LOCK.y - sy * 11.4, hex = Math.max(Math.abs(bx), Math.abs(bx * 0.5 + by * 0.866), Math.abs(bx * 0.5 - by * 0.866))
    if (hex < 1.35) put(slab(1.35 - hex, 9.7, 0.4), STEEL)
  }
  const ex = x - LOCK.x, ey = y - LOCK.y
  d = 1 - Math.hypot(ex / 4, ey / 6.6)
  if (d > 0) {
    put(slab(d * 4.6, 9.5, 0.6), BRASS)
    for (const s of [-1, 1]) { const q = Math.hypot(ex, ey - s * 5.1) / 0.65; if (q < 1) put(9.5 + 0.4 * Math.sqrt(1 - q * q), BRASS) }
    const key = Math.min(Math.hypot(ex, ey + 1.3) - 1.45, Math.max(Math.abs(ex) - 0.62 - (ey + 1) * 0.07, Math.abs(ey - 1) - 2.6))
    if (key < 0) { z = 9.4 - Math.min(-key * 14, 7); m = HOLE }
  }
  out.z = z; out.m = m
}
function plateAt(id) {
  return (x, y, out) => {
    const d = -sdBox(x, y, 31, 9, 31, 9, 1)
    out.z = NONE; out.m = 0
    if (d <= 0) return
    // a sheet bent by its screws
    out.z = slab(d, 1.5, 0.45) + (noise(x * 0.07 + 3, y * 0.12) - 0.5) * 0.5; out.m = id
    if (id === BRASS && d > 1.15 && d < 1.6) out.z -= 0.16 * Math.sin(((d - 1.15) / 0.45) * Math.PI)
    for (const [sx, a] of [[4, 0.5], [58, -0.9]]) {
      const ux = x - sx, uy = y - 9, q = Math.hypot(ux, uy) / 1.35
      if (q < 1) { out.z = 1.6 + 0.6 * Math.sqrt(1 - q * q * 0.9); out.m = STEEL; if (Math.abs(ux * Math.sin(a) - uy * Math.cos(a)) < 0.2) { out.z -= 0.5; out.m = HOLE } }
      else if (q < 1.25) out.z -= 0.15
    }
  }
}

/** The holder for the inmate's name: a folded steel frame with a typed card slid into it. The name itself is live text. */
function holderAt(x, y, out) {
  const d = -sdBox(x, y, 43, 9.5, 43, 9.5, 0.8), inner = -sdBox(x, y, 43, 9.5, 40.4, 6.9, 0.5)
  out.z = NONE; out.m = 0
  if (d <= 0) return
  if (inner > 0) { out.z = 0.7 + (noise(x * 0.06, y * 0.1 + 5) - 0.5) * 0.4; out.m = PAPER; return }
  out.z = slab(Math.min(d, -inner + 0.15), 2, 0.8); out.m = PAINT
  for (const sx of [1.35, 84.65]) { const q = Math.hypot(x - sx, y - 9.5) / 0.85; if (q < 1) { out.z = 2 + 0.6 * Math.sqrt(1 - q * q); out.m = STEEL } }
}

/* ---------- baking ---------- */
const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l] }
const L = unit(-0.46, -0.6, 0.72)
const LAMP = unit(-0.42, -0.6, 0.68)

/** @returns canvas with the object, its wear, its light and its soft shadow on what is behind it */
async function bake({ w, h, pad, at, text, plane, shade, rust = 1, out = 10, S = 16 }) {
  const W = Math.round((w + pad * 2) * S), H = Math.round((h + pad * 2) * S), N = W * H
  const z = new Float32Array(N), m = new Uint8Array(N), chip = new Float32Array(N), ink = new Float32Array(N)
  const o = { z: 0, m: 0 }
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) { at(k / S - pad, j / S - pad, o); z[i] = o.z; m[i] = o.m }
  if (text) {
    await document.fonts.load(`100px "League Gothic"`)
    const c = document.createElement('canvas'); c.width = W; c.height = H
    const g = c.getContext('2d')
    g.font = `${14.6 * S}px "League Gothic"`; g.letterSpacing = `${1.15 * S}px`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    g.filter = `blur(${0.07 * S}px)`
    g.fillText(text, (pad + w / 2 + 0.55) * S, (pad + h / 2 + 5.3) * S)
    const a = g.getImageData(0, 0, W, H).data
    for (let i = 0; i < N; i++) ink[i] = a[i * 4 + 3] / 255
  }
  // wear: edges and raised spots lose their paint first
  const r = Math.round(0.6 * S), ring = [[r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7 | 0, r * 0.7 | 0], [-r * 0.7 | 0, r * 0.7 | 0], [r * 0.7 | 0, -r * 0.7 | 0], [-r * 0.7 | 0, -r * 0.7 | 0]]
  const get = (a, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? NONE : a[y * W + x])
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) {
    if (!m[i] || m[i] === HOLE) continue
    let c = 0
    for (const [dx, dy] of ring) c += clamp((z[i] - get(z, k + dx, j + dy)) / 0.6, -1, 1)
    const x = k / S, y = j / S
    const v = (c / 8) * 0.42 + fbm(x * 0.16 + 5, y * 0.12, 3) * 0.5 + fbm(x * 1.1, y * 0.9 + 31, 5) * 0.62
    chip[i] = v
  }
  const thr = { [PAINT]: 0.745, [ENAMEL]: 0.765, [BRASS]: 0.66, [STEEL]: 0.6, [PAPER]: 9 }
  const base = Float32Array.from(z)
  for (let i = 0; i < N; i++) if (m[i] && m[i] !== HOLE) {
    const x = (i % W) / S, y = ((i / W) | 0) / S, bare = step(thr[m[i]], thr[m[i]] + 0.025, chip[i])
    if (m[i] === PAINT || m[i] === ENAMEL) z[i] -= bare * 0.11 - bare * fbm(x * 5, y * 5, 3) * 0.12
    z[i] += (fbm(x * 2.6, y * 2.6, 4) - 0.5) * (m[i] === PAINT ? 0.05 : 0.02)
    if (m[i] === BRASS && text) z[i] -= ink[i] * 0.42
    if (m[i] === ENAMEL) z[i] += ink[i] * 0.04
  }
  // occlusion and soft shadows, at half the detail
  const q = 2, w2 = W / q | 0, h2 = H / q | 0, ao = new Float32Array(w2 * h2), sh = new Float32Array(w2 * h2)
  const dirs = Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236 + 0.2), Math.sin(i * 0.5236 + 0.2)])
  const lights = Array.from({ length: 20 }, (_, i) => { const a = i * 2.4, s = Math.sqrt((i + 0.5) / 20) * 0.27; return unit(L[0] + Math.cos(a) * s, L[1] + Math.sin(a) * s, L[2]) })
  const reach = h < 30 ? 5 : 20
  for (let j = 0, i = 0; j < h2; j++) for (let k = 0; k < w2; k++, i++) {
    const x = k * q, y = j * q, solid = base[y * W + x] > NONE, z0 = solid ? base[y * W + x] : plane
    if (solid) {
      let s = 0
      for (const [dx, dy] of dirs) { let t = 0; for (const d of [0.5, 1.2, 2.6, 5]) { const n = get(base, Math.round(x + dx * d * S), Math.round(y + dy * d * S)); if (n > NONE) t = Math.max(t, (n - z0 - 0.05) / Math.hypot(d, n - z0)) } s += t }
      ao[i] = 1 - s / 12
    } else ao[i] = 1
    let lit = 0
    for (const [lx, ly, lz] of lights) {
      let hit = 0
      for (let t = 0.35; t < reach; t += 0.4) { const n = get(base, (x + lx * t * S) | 0, (y + ly * t * S) | 0), rz = z0 + lz * t + 0.12; if (n > rz && n - 5 < rz) { hit = 1; break } }
      lit += 1 - hit
    }
    sh[i] = lit / 20
  }
  // light
  const px = new Float32Array(N * 4)
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) {
    const i2 = Math.min(j / q | 0, h2 - 1) * w2 + Math.min(k / q | 0, w2 - 1), A = ao[i2], Sh = sh[i2]
    if (!m[i]) { px[i * 4 + 3] = (1 - Sh) * shade; continue }
    const x = k / S, y = j / S
    const zl = k ? z[i - 1] : NONE, zr = k < W - 1 ? z[i + 1] : NONE, zu = j ? z[i - W] : NONE, zd = j < H - 1 ? z[i + W] : NONE, zz = z[i]
    const dx = clamp(((zr > NONE ? zr : zz) - (zl > NONE ? zl : zz)) * S / 2, -2.6, 2.6), dy = clamp(((zd > NONE ? zd : zz) - (zu > NONE ? zu : zz)) * S / 2, -2.6, 2.6)
    const [nx, ny, nz] = unit(-dx, -dy, 1)
    const t = thr[m[i]], v = chip[i], bare = step(t, t + 0.025, v), halo = step(t - 0.13, t, v) * rust
    const tone = fbm(x * 0.5, y * 0.5 + 70, 4), fine = fbm(x * 4, y * 4, 3), scratch = step(0.74, 0.8, noise(x * 0.35 + y * 0.12, y * 7 - x * 2.1)) * step(0.5, 0.62, noise(x * 0.2, y * 0.2 + 9))
    let c, metal = 0, rough
    const rustC = [mix(0.03, 0.15, fine), mix(0.014, 0.06, fine), mix(0.008, 0.026, fine)]
    if (m[i] === HOLE) { c = [0.004, 0.004, 0.004]; rough = 1 }
    else if (m[i] === PAINT) {
      // old grey-green enamel over steel; the bare spots are half polished by hands, half rusted
      const g = 0.75 + tone * 0.55, run = step(0.6, 0.78, fbm(x * 0.9, y * 0.06 + 13, 3)) * 0.55 * rust
      c = [0.023 * g, 0.025 * g, 0.0255 * g]
      const stain = Math.max(halo * 0.55, run * 0.6)
      c = c.map((p, n) => mix(p, rustC[n] * 0.75, stain))
      rough = mix(0.3, 0.66, Math.max(tone * 0.5, stain))
      const polished = step(0.5, 0.66, fbm(x * 0.4 + 60, y * 0.3, 3)), worn = [0.36, 0.35, 0.33]
      c = c.map((p, n) => mix(p, mix(rustC[n], worn[n], polished), bare))
      metal = bare * polished; rough = mix(rough, mix(0.9, 0.42, polished), bare)
      c = c.map((p) => mix(p, 0.13, scratch * 0.3 * step(0.45, 0.65, tone)))
    } else if (m[i] === STEEL) { const d = 0.35 + fine * 0.6; c = [0.34 * d, 0.32 * d, 0.29 * d].map((p, n) => mix(p, rustC[n], halo * 0.6)); metal = 0.8; rough = 0.45 }
    else if (m[i] === BRASS) {
      // brass gone brown, bright only where it gets rubbed
      const pat = step(0.42, 0.8, tone * 0.65 + fine * 0.3 + (1 - A) * 0.6)
      c = [mix(0.86, 0.36, pat), mix(0.56, 0.2, pat), mix(0.16, 0.05, pat)]
      c = c.map((p, n) => mix(p, [0.95, 0.72, 0.34][n], Math.max(bare * 0.6, scratch * 0.5)))
      metal = 0.75; rough = mix(0.3, 0.6, pat)
      const full = ink[i] * (1 - step(0.68, 0.76, fbm(x * 1.3 + 8, y * 1.3, 4)) * 0.5)
      c = c.map((p) => mix(p, 0.006, full)); metal *= 1 - full; rough = mix(rough, 0.7, full)
    } else if (m[i] === PAPER) {
      // an old card: yellowed, dirtier towards its edges
      const g = 0.82 + tone * 0.22 + fine * 0.05, dirt = step(0.5, 0.75, fbm(x * 0.5 + 20, y * 0.5, 4)) * 0.22 + (1 - A) * 0.5
      c = [mix(0.5 * g, 0.24, dirt), mix(0.46 * g, 0.18, dirt), mix(0.365 * g, 0.1, dirt)]; rough = 0.95
    } else {
      // vitreous enamel: yellowed white, red lettering, chipped down to rust
      const g = 0.8 + tone * 0.3
      c = [0.6 * g, 0.555 * g, 0.45 * g]
      const red = ink[i] * (1 - step(0.68, 0.75, fbm(x * 1.5 + 80, y * 1.5, 4)) * 0.5)
      c = [mix(c[0], 0.2, red), mix(c[1], 0.009, red), mix(c[2], 0.008, red)]
      c = c.map((p, n) => mix(mix(p, rustC[n], halo * 0.42), rustC[n] * 0.55, bare))
      rough = mix(0.24, 0.9, bare)
    }
    const nl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * Sh, cav = A * A
    const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1
    const hl = unit(L[0], L[1], L[2] + 1), nh = Math.max(0, nx * hl[0] + ny * hl[1] + nz * hl[2]), a2 = rough ** 4
    const ggx = (a2 / (Math.PI * ((nh * nh * (a2 - 1) + 1) ** 2))) * 0.25 * nl
    // what the metal reflects: one lamp up left, a dim room, a cold edge from the right
    const lamp = Math.exp((rx * LAMP[0] + ry * LAMP[1] + rz * LAMP[2] - 1) * mix(22, 3, rough)) * mix(1.5, 0.5, rough) * mix(0.35, 1, Sh)
    const env = lamp + 0.07 + step(0.55, 0.98, rx) * 0.22 + step(0.2, 1, -ry) * 0.12
    const warm = [1.06, 1, 0.9], amb = 0.15 + 0.14 * -ny + 0.04 * nx, pool = mix(1.2, 0.62, clamp((k / W) * 0.45 + (j / H) * 0.6))
    for (let n = 0; n < 3; n++) {
      const f0 = mix(m[i] === PAINT ? 0.11 : 0.045, c[n], metal), lit = pool * (c[n] * (1 - metal) * (nl * 2.9 * warm[n] + amb * cav) + f0 * (Math.min(ggx, 5) * 1.6 * warm[n] + env * cav * mix(1.5, 2.1, metal)))
      px[i * 4 + n] = Math.pow(clamp(lit / (1 + lit * 0.35)), 1 / 2.2)
    }
    px[i * 4 + 3] = 1
  }
  // down to size, colours weighted by coverage
  const ow = Math.round((w + pad * 2) * out), oh = Math.round((h + pad * 2) * out), c = document.createElement('canvas')
  c.width = W; c.height = H
  const img = new ImageData(W, H)
  for (let i = 0; i < N * 4; i++) img.data[i] = px[i] * 255 + 0.5
  c.getContext('2d').putImageData(img, 0, 0)
  const small = document.createElement('canvas'); small.width = ow; small.height = oh
  const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, ow, oh)
  document.body.append(small)
  return small
}
async function bakeAll(to) {
  document.querySelectorAll('canvas').forEach((c) => c.remove())
  const jobs = {
    puerta: { w: 112, h: 137.5, pad: 12, at: doorAt, plane: -1.2, shade: 0.66 },
    'placa-laton': { w: 62, h: 18, pad: 3, at: plateAt(BRASS), text: 'CULPABLE', plane: -0.4, shade: 0.7, rust: 0.4 },
    'placa-esmalte': { w: 62, h: 18, pad: 3, at: plateAt(ENAMEL), text: 'CULPABLE', plane: -0.4, shade: 0.7 },
    'ficha-nombre': { w: 86, h: 19, pad: 3, at: holderAt, plane: -0.8, shade: 0.7 },
  }
  const sizes = {}
  for (const [name, job] of Object.entries(jobs)) {
    const blob = await new Promise(async (ok) => (await bake(job)).toBlob(ok, 'image/webp', 0.86))
    sizes[name] = blob.size
    if (to) await fetch(`${to}/${name}.webp`, { method: 'POST', body: await blob.arrayBuffer() })
  }
  return sizes
}
