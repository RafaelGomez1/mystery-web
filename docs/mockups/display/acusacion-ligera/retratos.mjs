// Invented portraits as real JPEG files: a photo the TV has to decode, not a drawing it repaints.
// Run from the repo root: node docs/mockups/display/acusacion-ligera/retratos.mjs
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { jpegjs } = createRequire(import.meta.url)('../../../../node_modules/playwright-core/lib/utilsBundle.js')
const N = 1200 // bigger than the wall needs, as real portraits may be
const PEOPLE = [[30, 0.74], [205, 0.62], [150, 0.8], [330, 0.7], [110, 0.58], [285, 0.77], [15, 0.6], [180, 0.72], [240, 0.66], [50, 0.82]]

const rgb = (h, s, v) => [5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) })
PEOPLE.forEach(([hue, skin], k) => {
  let seed = k * 7919 + 17
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 9; i++) rnd()
  const head = 108 + rnd() * 20, wide = 220 + rnd() * 60, part = rnd() - 0.5
  const coat = rgb(hue, 0.3, 0.2), face = rgb(25, 0.34, skin), locks = rgb(25, 0.4, k % 3 ? 0.1 : 0.45), wall = rgb(hue, 0.16, 0.52)
  const data = Buffer.alloc(N * N * 4, 255)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x * 640 / N, py = y * 640 / N, dx = px - 320, dy = py - 270, fx = dx / head, fy = dy / (head * 1.3)
    let light = 1.12 - 0.5 * (x / N) - 0.16 * (y / N), c = wall
    const oval = (cx, cy, rx, ry) => ((fx - cx) / rx) ** 2 + ((fy - cy) / ry) ** 2 < 1
    if (fx * fx + fy * fy < 1 && fy > -0.55 + 0.25 * Math.sin(fx * 2 + part)) {
      c = face
      light *= (1 - 0.35 * Math.max(0, fx)) * (1 - 0.12 * fy * fy)
      for (const e of [-0.4, 0.4]) { if (oval(e, -0.05, 0.15, 0.045)) light *= 0.35; if (oval(e, -0.2, 0.22, 0.03)) light *= 0.5 }
      if (oval(0, 0.5, 0.3, 0.035)) light *= 0.55
      if (Math.abs(fx - 0.07) < 0.035 && fy > 0 && fy < 0.25) light *= 0.8
    } else if ((dx / (head * 1.16)) ** 2 + ((dy + 22) / (head * 1.42)) ** 2 < 1 && dy < 60) c = locks
    else if (py > 430 + (dx / wide) ** 2 * 120) c = coat
    else if (Math.abs(dx) < 52 && dy > 60) { c = face; light *= 0.68 }
    const grain = (rnd() + rnd() + rnd() - 1.5) * 16
    for (let i = 0; i < 3; i++) data[(y * N + x) * 4 + i] = Math.max(0, Math.min(255, c[i] * light + grain))
  }
  writeFileSync(new URL(`./img/sospechoso-${k + 1}.jpg`, import.meta.url), jpegjs.encode({ data, width: N, height: N }, 82).data)
})
