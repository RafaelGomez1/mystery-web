/**
 * A post-it being thrown away, as a mesh of points: peeled from the bottom-right corner, lifted off the felt,
 * crumpled into a ball, tossed in an arc and dropped into the basket. Pure: it only says where every point is at a
 * given time, so the drawing (paperCanvas) stays simple and this part is unit-tested.
 *
 * Coordinates are board pixels, y down, z toward the viewer. Points come out already in perspective, scaled around
 * the paper's own centre, so the ball lands where the basket is drawn wherever it sits on the board.
 */

/** Grid cells per side: (N + 1)² points. */
export const PAPER_N = 16

/** Nominal length of each part, in ms. The whole throw is stretched or squeezed to the job's length. */
export const PAPER_PHASES = { peel: 420, lift: 260, crumple: 720, toss: 620, drop: 420 } as const
export const PAPER_MS = Object.values(PAPER_PHASES).reduce((a, b) => a + b, 0)

export type PaperPart = keyof typeof PAPER_PHASES

export type PaperOptions = {
  /** The sheet's size and centre on the board, and its tilt in radians. */
  w: number
  h: number
  cx: number
  cy: number
  tilt: number
  /** Where the basket's opening is, and the board's height (it sets the arc and the depth). */
  binX: number
  binY: number
  boardH: number
  /** Seeds the creases: the same seed crumples the same way. */
  seed?: number
}

export type PaperFrame = {
  /** x, y, z for every point, row by row from the top-left corner. */
  pos: Float32Array
  part: PaperPart
  /** 0 → 1 while the ball goes down into the basket (it darkens in there). */
  drop: number
  /** How much of a shadow the paper still throws on the felt. */
  shadow: number
}

type Point = { u: number; v: number; fx: number; fy: number; rn: number; ang: number; jit: number; w: [number, number, number] }

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t)
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3)

function hash(i: number, j: number, s: number): number {
  const x = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453
  return x - Math.floor(x)
}

function noise(x: number, y: number, s: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = smooth(x - i)
  const fy = smooth(y - j)
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), fx), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), fx), fy)
}

export function createPaper(o: PaperOptions) {
  const { w, h, boardH } = o
  const seed = o.seed ?? 1
  const lifted = 0.1 * boardH
  const focal = 1.6 * boardH
  const rc = 0.32 * h
  const radius = 0.15 * w
  const dirLen = Math.hypot(0.32, 1)
  const dir = [0.32 / dirLen, 1 / dirLen]
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ((sx * w) / 2) * dir[0] + ((sy * h) / 2) * dir[1]))
  const smin = Math.min(...corners)
  const smax = Math.max(...corners)

  const points: Point[] = []
  for (let j = 0; j <= PAPER_N; j++) {
    for (let i = 0; i <= PAPER_N; i++) {
      const u = i / PAPER_N
      const v = j / PAPER_N
      const fx = (u - 0.5) * w
      const fy = (v - 0.5) * h
      points.push({
        u,
        v,
        fx,
        fy,
        rn: Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2,
        ang: Math.atan2(fy, fx),
        jit: 0.7 + 0.6 * noise(i * 0.45, j * 0.45, seed) + 0.18 * (hash(i, j, seed) - 0.5),
        w: [hash(i, j, seed + 1) - 0.5, hash(i, j, seed + 2) - 0.5, hash(i, j, seed + 3) - 0.5],
      })
    }
  }
  const pos = new Float32Array(points.length * 3)

  /** The sheet rolling up around a cylinder as the peel front moves toward the glue strip. */
  const curl = (peel: number, p: Point, out: number[]) => {
    const s = p.fx * dir[0] + p.fy * dir[1]
    const front = smax - peel * (smax - smin) * 0.82
    const d = Math.max(0, s - front)
    const phi = d / rc
    out[0] = p.fx - dir[0] * d + dir[0] * rc * Math.sin(phi)
    out[1] = p.fy - dir[1] * d + dir[1] * rc * Math.sin(phi)
    out[2] = rc * (1 - Math.cos(phi))
  }

  function at(ms: number): PaperFrame {
    let t = ms
    const peel = clamp(t / PAPER_PHASES.peel)
    t -= PAPER_PHASES.peel
    const lift = clamp(t / PAPER_PHASES.lift)
    t -= PAPER_PHASES.lift
    const crum = clamp(t / PAPER_PHASES.crumple)
    t -= PAPER_PHASES.crumple
    const toss = clamp(t / PAPER_PHASES.toss)
    t -= PAPER_PHASES.toss
    const drop = clamp(t / PAPER_PHASES.drop)
    const part: PaperPart = drop > 0 ? 'drop' : toss > 0 ? 'toss' : crum > 0 ? 'crumple' : lift > 0 ? 'lift' : 'peel'

    // The whole sheet's motion.
    const le = outCubic(lift)
    const ce = inOut(crum)
    let cx = o.cx
    let cy = o.cy - 0.05 * h * le - 0.04 * h * ce
    let cz = lifted * le
    const rx = -0.12 * le + 1.5 * ce + 6.5 * toss + 2 * drop
    const ry = 0.9 * ce + 4.2 * toss + 1.2 * drop
    const rz = o.tilt + 0.12 * le + 0.6 * ce + 2.6 * toss + 0.8 * drop
    if (toss > 0) {
      // A quadratic arc from where it was crumpled to above the basket, never above the board's top edge.
      const p0x = o.cx
      const p0y = o.cy - 0.09 * h
      const p1x = (p0x + o.binX) / 2
      const p1y = Math.max(h * 0.6, Math.min(p0y, o.binY) - 0.3 * boardH)
      const a = (1 - toss) * (1 - toss)
      const b = 2 * (1 - toss) * toss
      const c = toss * toss
      cx = a * p0x + b * p1x + c * o.binX
      cy = a * p0y + b * p1y + c * o.binY
      cz = lifted + 0.24 * boardH * Math.sin(Math.PI * toss)
    }
    if (drop > 0) {
      cx = o.binX
      cy = o.binY
      // Falls in, then a small bounce off the bottom.
      const g = drop < 0.78 ? Math.pow(drop / 0.78, 2) : 1 - 0.06 * Math.sin(((drop - 0.78) / 0.22) * Math.PI)
      cz = lerp(lifted, -0.55 * boardH, g)
    }
    const cX = Math.cos(rx)
    const sX = Math.sin(rx)
    const cY = Math.cos(ry)
    const sY = Math.sin(ry)
    const cZ = Math.cos(rz)
    const sZ = Math.sin(rz)

    const a = [0, 0, 0]
    for (let k = 0; k < points.length; k++) {
      const p = points[k]
      curl(lift > 0 ? 1 : peel, p, a)
      let x = a[0]
      let y = a[1]
      let z = a[2]
      if (lift > 0) {
        // Held loosely: the roll relaxes into a soft bow.
        const bow = 0.12 * h * (1 - Math.pow(2 * p.u - 1, 2)) + 0.1 * h * p.v * p.v
        const s = smooth(lift)
        x = lerp(x, p.fx, s)
        y = lerp(y, p.fy, s)
        z = lerp(z, bow, s)
      }
      if (crum > 0) {
        // Edges go in first; every point ends on a lumpy ball, the middle of the note facing out.
        const delay = 0.42 * (1 - p.rn)
        const cv = clamp((crum - delay) / (1 - delay))
        const e = inOut(cv)
        const th = p.rn * Math.PI * 0.94
        const r = radius * p.jit
        const wr = 0.11 * w * Math.sin(Math.PI * cv)
        x = lerp(x, r * Math.sin(th) * Math.cos(p.ang), e) + p.w[0] * wr
        y = lerp(y, r * Math.sin(th) * Math.sin(p.ang), e) + p.w[1] * wr
        z = lerp(z, r * Math.cos(th), e) + p.w[2] * wr * 1.4
      }
      // Rotate about x, then y, then z.
      const y1 = y * cX - z * sX
      const z1 = y * sX + z * cX
      const x2 = x * cY + z1 * sY
      const z2 = -x * sY + z1 * cY
      const x3 = x2 * cZ - y1 * sZ
      const y3 = x2 * sZ + y1 * cZ
      const wz = cz + z2
      const k2 = focal / (focal - wz)
      pos[k * 3] = cx + x3 * k2
      pos[k * 3 + 1] = cy + y3 * k2
      pos[k * 3 + 2] = wz
    }
    const shadow = part === 'toss' ? 1 - toss : part === 'drop' ? 0 : 1
    return { pos, part, drop, shadow }
  }

  return { at, total: PAPER_MS, uv: points.map((p) => [p.u, p.v] as const) }
}

export type Paper = ReturnType<typeof createPaper>
