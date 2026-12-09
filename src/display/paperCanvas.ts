import { PAPER_N, type PaperFrame } from './paper'

/**
 * Draws a crumpling post-it on a 2D canvas: the note's own face is mapped onto each triangle of the mesh and lit
 * per facet, the back is plain yellow, and the felt gets a soft shadow while the paper is still near it.
 */

/** Light from the top left, in front of the board (y down, z toward the viewer). */
const LIGHT = (() => {
  const v = [-0.35, -0.55, 0.76]
  const m = Math.hypot(...v)
  return v.map((c) => c / m)
})()
/** A flat sheet facing the room gets this much light: it is drawn exactly as the DOM note was. */
const FLAT = LIGHT[2]

const TRIS: [number, number, number][] = []
for (let j = 0; j < PAPER_N; j++) {
  for (let i = 0; i < PAPER_N; i++) {
    const a = j * (PAPER_N + 1) + i
    const c = a + PAPER_N + 1
    TRIS.push([a, a + 1, c], [a + 1, c + 1, c])
  }
}
/** The outline of the sheet, for its shadow. */
const RING: number[] = (() => {
  const n = PAPER_N
  const ring: number[] = []
  for (let i = 0; i <= n; i++) ring.push(i)
  for (let j = 1; j <= n; j++) ring.push(j * (n + 1) + n)
  for (let i = n - 1; i >= 0; i--) ring.push(n * (n + 1) + i)
  for (let j = n - 1; j > 0; j--) ring.push(j * (n + 1))
  return ring
})()

const PAPER_TOP = '#f7e478'
const PAPER_MID = '#f1d964'
const PAPER_LOW = '#e6ca50'

/** Paints the post-it from its DOM: paper, glue strip, grain and the handwriting where the browser laid it out. */
export function paintSheet(sheet: HTMLElement, text: HTMLElement | null, scale: number, withText: boolean): HTMLCanvasElement | null {
  const w = sheet.offsetWidth
  const h = sheet.offsetHeight
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const g = canvas.getContext('2d')
  if (!g) return null
  g.scale(scale, scale)
  const grd = g.createLinearGradient(0, 0, w * 0.1, h)
  grd.addColorStop(0, withText ? PAPER_TOP : '#eed65f')
  grd.addColorStop(0.46, withText ? PAPER_MID : '#e8cf57')
  grd.addColorStop(1, withText ? PAPER_LOW : '#e2c64c')
  g.fillStyle = grd
  g.fillRect(0, 0, w, h)
  for (let k = 0; k < 1800; k++) {
    g.fillStyle = `rgba(110,80,0,${(k % 7) * 0.01})`
    g.fillRect(((k * 73) % 997) / 997 * w, ((k * 131) % 991) / 991 * h, 0.7, 0.7)
  }
  if (!withText || !text) return canvas
  const strip = parseFloat(getComputedStyle(sheet).paddingTop) * 0.75
  g.fillStyle = 'rgba(255,255,255,0.12)'
  g.fillRect(0, 0, w, strip)
  const style = getComputedStyle(text)
  g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  g.fillStyle = 'rgba(17,17,17,0.93)'
  g.textBaseline = 'alphabetic'
  const m = g.measureText('Hg')
  const asc = m.fontBoundingBoxAscent || parseFloat(style.fontSize) * 0.8
  const desc = m.fontBoundingBoxDescent || parseFloat(style.fontSize) * 0.2
  const base = text.getBoundingClientRect()
  const box = sheet.getBoundingClientRect()
  // Word by word, where the browser put them (offsets inside the sheet, so its tilt does not matter).
  const words = text.querySelectorAll<HTMLElement>('.dk-w')
  if (words.length > 0) {
    for (const word of words) {
      const top = word.offsetTop + text.offsetTop
      g.fillText(word.textContent ?? '', word.offsetLeft + text.offsetLeft, top + (word.offsetHeight - (asc + desc)) / 2 + asc)
    }
  } else {
    g.fillText(text.textContent ?? '', base.left - box.left, asc)
  }
  return canvas
}

export class PaperCanvas {
  private readonly canvas: HTMLCanvasElement
  private readonly g: CanvasRenderingContext2D
  private readonly front: HTMLCanvasElement
  private readonly back: HTMLCanvasElement
  private readonly uv: readonly (readonly [number, number])[]
  private readonly dpr: number
  private readonly depth = new Float32Array(TRIS.length)
  private readonly order = TRIS.map((_, i) => i)

  private constructor(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D, front: HTMLCanvasElement, back: HTMLCanvasElement, uv: readonly (readonly [number, number])[]) {
    this.canvas = canvas
    this.g = g
    this.front = front
    this.back = back
    this.uv = uv
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * this.dpr))
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * this.dpr))
  }

  /** Null when the browser gives no 2D context: the caller then lets the note simply go. */
  static create(canvas: HTMLCanvasElement, front: HTMLCanvasElement, back: HTMLCanvasElement, uv: readonly (readonly [number, number])[]) {
    const g = canvas.getContext('2d')
    return g ? new PaperCanvas(canvas, g, front, back, uv) : null
  }

  clear() {
    this.g.setTransform(1, 0, 0, 1, 0, 0)
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  draw(frame: PaperFrame, dark: number) {
    const { g, dpr, depth, order, uv } = this
    const P = frame.pos
    this.clear()
    if (frame.shadow > 0.01) this.shadow(P, frame.shadow)
    for (let t = 0; t < TRIS.length; t++) {
      const [a, b, c] = TRIS[t]
      depth[t] = P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]
    }
    order.sort((x, y) => depth[x] - depth[y])
    const fw = this.front.width
    const fh = this.front.height
    const grow = 0.6 / dpr
    for (const t of order) {
      const [a, b, c] = TRIS[t]
      const x0 = P[a * 3], y0 = P[a * 3 + 1], z0 = P[a * 3 + 2]
      const x1 = P[b * 3], y1 = P[b * 3 + 1], z1 = P[b * 3 + 2]
      const x2 = P[c * 3], y2 = P[c * 3 + 1], z2 = P[c * 3 + 2]
      let nx = (y1 - y0) * (z2 - z0) - (z1 - z0) * (y2 - y0)
      let ny = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0)
      let nz = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
      const len = Math.hypot(nx, ny, nz) || 1
      const facing = nz > 0
      if (!facing) {
        nx = -nx
        ny = -ny
        nz = -nz
      }
      const light = Math.max(0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / len)
      const k = 1 + 0.95 * (light - FLAT) - dark
      // Each triangle grows by a hair so its neighbours overlap instead of leaving seams.
      const mx = (x0 + x1 + x2) / 3
      const my = (y0 + y1 + y2) / 3
      g.save()
      g.beginPath()
      for (const [x, y] of [[x0, y0], [x1, y1], [x2, y2]]) {
        const dx = x - mx
        const dy = y - my
        const l = Math.hypot(dx, dy) || 1
        g.lineTo((x + (dx / l) * grow) * dpr, (y + (dy / l) * grow) * dpr)
      }
      g.closePath()
      g.clip()
      const s0x = uv[a][0] * fw, s0y = uv[a][1] * fh
      const s1x = uv[b][0] * fw, s1y = uv[b][1] * fh
      const s2x = uv[c][0] * fw, s2y = uv[c][1] * fh
      const det = (s1x - s0x) * (s2y - s0y) - (s2x - s0x) * (s1y - s0y) || 1
      const d1x = (x1 - x0) * dpr, d1y = (y1 - y0) * dpr
      const d2x = (x2 - x0) * dpr, d2y = (y2 - y0) * dpr
      const m11 = (d1x * (s2y - s0y) - d2x * (s1y - s0y)) / det
      const m12 = (d1y * (s2y - s0y) - d2y * (s1y - s0y)) / det
      const m21 = (d2x * (s1x - s0x) - d1x * (s2x - s0x)) / det
      const m22 = (d2y * (s1x - s0x) - d1y * (s2x - s0x)) / det
      g.setTransform(m11, m12, m21, m22, x0 * dpr - m11 * s0x - m21 * s0y, y0 * dpr - m12 * s0x - m22 * s0y)
      g.drawImage(facing ? this.front : this.back, 0, 0)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.fillStyle = k < 1 ? `rgba(30,20,0,${Math.min(0.85, 1 - k)})` : `rgba(255,252,235,${Math.min(0.3, (k - 1) * 0.7)})`
      g.fill()
      g.restore()
    }
  }

  /** The outline thrown onto the felt along the light: softer and fainter as the paper rises. */
  private shadow(P: Float32Array, strength: number) {
    const { g, dpr } = this
    let z = 0
    for (let k = 2; k < P.length; k += 3) z += P[k]
    z /= P.length / 3
    g.save()
    g.filter = `blur(${(3 + z * 0.09) * dpr}px)`
    g.fillStyle = `rgba(0,0,0,${0.5 * strength * Math.max(0, Math.min(1, 1 - z / 260))})`
    g.beginPath()
    for (const k of RING) {
      const lift = Math.max(0, P[k * 3 + 2]) + 3
      g.lineTo((P[k * 3] + lift * 0.32) * dpr, (P[k * 3 + 1] + lift * 0.62) * dpr)
    }
    g.fill()
    g.restore()
  }
}
