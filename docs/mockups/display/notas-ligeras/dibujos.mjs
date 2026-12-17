// Draws the light notes' ready-made pictures, with no library. Run from the repo root (Node 22+):
//   node docs/mockups/display/notas-ligeras/dibujos.mjs
// img/bola.png: the paper being crumpled, in steps, from the app's own crumple maths (src/display/paper.ts).
// img/papel.png: the post-it's grain, instead of an SVG filter.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { createPaper, PAPER_N, PAPER_PHASES } from '../../../../src/display/paper.ts'

function png(name, w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) Buffer.from(px.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1)
  const part = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8)
  writeFileSync(new URL(`img/${name}`, import.meta.url), Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(raw, { level: 9 })), part('IEND', Buffer.alloc(0))]))
}

/* ---------- The ball ---------- */
const STEPS = [0.2, 0.36, 0.5, 0.64, 0.8, 1] // how crumpled each drawing is
const CELL = 320, SPAN = 1.4, SS = 3 // a cell is 1.4 sheets wide
const W = 200, H = 160, BOARD = 1150
const L = [-0.35, -0.55, 0.76].map((c, _, v) => c / Math.hypot(...v))
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t)
const ramp = (stops, v) => (v < 0.46 ? mix(stops[0], stops[1], v / 0.46) : mix(stops[1], stops[2], (v - 0.46) / 0.54))
const FRONT = [[0xf7, 0xe4, 0x78], [0xf1, 0xd9, 0x64], [0xe6, 0xca, 0x50]]
const BACK = [[0xee, 0xd6, 0x5f], [0xe8, 0xcf, 0x57], [0xe2, 0xc6, 0x4c]]
// Three lines of scribble stand for any note's words.
const WORDS = [[[0.1, 0.34], [0.4, 0.72]], [[0.1, 0.48], [0.54, 0.84]], [[0.1, 0.4]]]
const inked = (u, v) => WORDS.some((line, i) => line.some(([a, b]) => u > a && u < b && Math.abs(v - (0.32 + i * 0.2) - 0.022 * Math.sin(u * 95 + i) - 0.02 * Math.sin(u * 53)) < 0.017))

const paper = createPaper({ w: W, h: H, cx: 0, cy: 0, tilt: 0, binX: 900, binY: 400, boardH: BOARD, seed: 7 })
const tris = []
for (let j = 0; j < PAPER_N; j++) for (let i = 0; i < PAPER_N; i++) {
  const a = j * (PAPER_N + 1) + i, c = a + PAPER_N + 1
  tris.push([a, a + 1, c], [a + 1, c + 1, c])
}
const N = CELL * SS
const sheet = new Uint8ClampedArray(CELL * STEPS.length * CELL * 4)
STEPS.forEach((crum, s) => {
  const { pos: P } = paper.at(PAPER_PHASES.peel + PAPER_PHASES.lift + PAPER_PHASES.crumple * crum)
  const n = P.length / 3
  let mx = 0, my = 0
  for (let k = 0; k < n; k++) { mx += P[k * 3] / n; my += P[k * 3 + 1] / n } // centred, so that it can spin in place
  const unit = N / (SPAN * W)
  const X = (k) => (P[k * 3] - mx) * unit + N / 2, Y = (k) => (P[k * 3 + 1] - my) * unit + N / 2
  const depth = new Float32Array(N * N).fill(-Infinity), rgb = new Float32Array(N * N * 3)
  for (const [a, b, c] of tris) {
    const at = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]
    const [p, q, r] = [at(a), at(b), at(c)]
    const e = q.map((v, i) => v - p[i]), f = r.map((v, i) => v - p[i])
    let m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const front = m[2] > 0, len = Math.hypot(...m) || 1
    m = m.map((v) => (front ? v : -v) / len)
    const light = Math.max(0, m[0] * L[0] + m[1] * L[1] + m[2] * L[2])
    const k = 1 + 0.95 * (light - L[2])
    const [x0, y0, x1, y1, x2, y2] = [X(a), Y(a), X(b), Y(b), X(c), Y(c)]
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if (!area) continue
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2))); y <= Math.min(N - 1, Math.max(y0, y1, y2)); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2))); x <= Math.min(N - 1, Math.max(x0, x1, x2)); x++) {
        const wb = ((x + 0.5 - x0) * (y2 - y0) - (x2 - x0) * (y + 0.5 - y0)) / area
        const wc = ((x1 - x0) * (y + 0.5 - y0) - (x + 0.5 - x0) * (y1 - y0)) / area
        const wa = 1 - wb - wc
        if (wa < -0.01 || wb < -0.01 || wc < -0.01) continue
        const z = wa * p[2] + wb * q[2] + wc * r[2], o = y * N + x
        if (z <= depth[o]) continue
        depth[o] = z
        const u = wa * paper.uv[a][0] + wb * paper.uv[b][0] + wc * paper.uv[c][0]
        const v = wa * paper.uv[a][1] + wb * paper.uv[b][1] + wc * paper.uv[c][1]
        const base = front && inked(u, v) ? [38, 33, 18] : ramp(front ? FRONT : BACK, v)
        rgb.set(k < 1 ? mix(base, [30, 20, 0], Math.min(0.85, 1 - k)) : mix(base, [255, 252, 235], Math.min(0.3, (k - 1) * 0.7)), o * 3)
      }
    }
  }
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    let hit = 0, c = [0, 0, 0]
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const o = (y * SS + j) * N + x * SS + i
      if (depth[o] > -Infinity) { hit++; c = c.map((v, n) => v + rgb[o * 3 + n]) }
    }
    if (hit) sheet.set([...c.map((v) => v / hit), (hit / SS / SS) * 255], (y * CELL * STEPS.length + s * CELL + x) * 4)
  }
})
png('bola.png', CELL * STEPS.length, CELL, sheet)

/* ---------- The grain ---------- */
const G = 120, grain = new Uint8ClampedArray(G * G * 4)
let seed = 7
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
for (let i = 0; i < G * G; i++) grain.set([140, 115, 26, 255 * 0.3 * 0.22 * (0.2 + 0.6 * ((random() + random()) / 2))], i * 4)
png('papel.png', G, G, grain)
