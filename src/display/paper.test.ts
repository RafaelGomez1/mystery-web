import { describe, expect, it } from 'vitest'
import { createPaper, PAPER_MS, PAPER_N, PAPER_PHASES } from './paper'

const opts = { w: 100, h: 80, cx: 300, cy: 200, tilt: 0.1, binX: 900, binY: 600, boardH: 700, seed: 3 }
const points = (pos: Float32Array) => Array.from({ length: pos.length / 3 }, (_, k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]])
const centroid = (pos: Float32Array) => {
  const p = points(pos)
  return p.reduce((a, b) => a.map((v, i) => v + b[i] / p.length), [0, 0, 0])
}
const spread = (pos: Float32Array) => {
  const c = centroid(pos)
  return Math.max(...points(pos).map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])))
}

describe('createPaper', () => {
  it('starts as the flat, tilted sheet exactly where the note was', () => {
    const paper = createPaper(opts)
    const f = paper.at(0)
    expect(f.part).toBe('peel')
    expect(f.pos).toHaveLength((PAPER_N + 1) ** 2 * 3)
    const [x, y, z] = points(f.pos)[0]
    // The top-left corner, rotated by the tilt around the centre, on the felt.
    const cx = (-opts.w / 2) * Math.cos(opts.tilt) - (-opts.h / 2) * Math.sin(opts.tilt)
    const cy = (-opts.w / 2) * Math.sin(opts.tilt) + (-opts.h / 2) * Math.cos(opts.tilt)
    expect(x).toBeCloseTo(opts.cx + cx, 3)
    expect(y).toBeCloseTo(opts.cy + cy, 3)
    expect(z).toBeCloseTo(0, 5)
    expect(f.shadow).toBe(1)
    expect(paper.uv[0]).toEqual([0, 0])
    expect(paper.uv.at(-1)).toEqual([1, 1])
  })

  it('peels from the bottom-right corner first, the glue strip last', () => {
    const f = createPaper({ ...opts, tilt: 0 }).at(PAPER_PHASES.peel * 0.5)
    const p = points(f.pos)
    const bottomRight = p[p.length - 1]
    const topLeft = p[0]
    expect(bottomRight[2]).toBeGreaterThan(5)
    expect(topLeft[2]).toBeCloseTo(0, 5)
  })

  it('goes through its parts in order, crumpled smaller than the sheet', () => {
    const paper = createPaper(opts)
    let t = 0
    const parts = (Object.keys(PAPER_PHASES) as (keyof typeof PAPER_PHASES)[]).map((part) => {
      const at = t + PAPER_PHASES[part] / 2
      t += PAPER_PHASES[part]
      return paper.at(at).part
    })
    expect(parts).toEqual(['peel', 'lift', 'crumple', 'toss', 'drop'])
    expect(paper.total).toBe(PAPER_MS)
    const flat = spread(paper.at(0).pos)
    const ball = spread(paper.at(PAPER_PHASES.peel + PAPER_PHASES.lift + PAPER_PHASES.crumple).pos)
    expect(ball).toBeLessThan(flat * 0.5)
  })

  it('arcs over to the basket, never above the board, and ends inside it', () => {
    const paper = createPaper({ ...opts, cy: 40 })
    const tossStart = PAPER_PHASES.peel + PAPER_PHASES.lift + PAPER_PHASES.crumple
    const peak = paper.at(tossStart + PAPER_PHASES.toss / 2)
    expect(peak.shadow).toBeCloseTo(0.5, 1)
    expect(centroid(peak.pos)[1]).toBeGreaterThan(0)
    const end = paper.at(PAPER_MS)
    expect(end.part).toBe('drop')
    expect(end.drop).toBe(1)
    expect(end.shadow).toBe(0)
    const [x, y, z] = centroid(end.pos)
    expect(x).toBeCloseTo(opts.binX, -1)
    expect(y).toBeCloseTo(opts.binY, -1)
    expect(z).toBeLessThan(0)
  })

  it('crumples the same way for the same seed, and differently for another', () => {
    const mid = PAPER_PHASES.peel + PAPER_PHASES.lift + PAPER_PHASES.crumple * 0.6
    const a = Array.from(createPaper(opts).at(mid).pos)
    expect(Array.from(createPaper(opts).at(mid).pos)).toEqual(a)
    expect(Array.from(createPaper({ ...opts, seed: 4 }).at(mid).pos)).not.toEqual(a)
    expect(Array.from(createPaper({ ...opts, seed: undefined }).at(0).pos)).toHaveLength(a.length)
  })
})
