import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { FinaleKind } from '../accusation/finaleModel'
import type { Character } from '../api/client'
import { CulpritPrint } from '../components/CulpritPrint'
import { cue, useChoreography } from './choreography'
import { play, sleep } from './motion'

/** Overshoots a little: a print pulled off the board, an arm thrown. */
const SNAP = 'cubic-bezier(0.25, 1.45, 0.45, 1)'
const THROW = 'cubic-bezier(0.5, 0, 0.75, 0)'
/** A rubber stamp: fast in, a slight bounce on the paper. */
const STAMP = 'cubic-bezier(0.2, 0.9, 0.3, 1.15)'
const STRINGS = 6

type Props = {
  kind: FinaleKind
  culprit: Pick<Character, 'id' | 'name' | 'imageUrl'>
  /** The grid gives way to the end board: the print is flown onto it next. */
  onSwap: () => void
  onDone: () => void
}

type Box = { left: number; top: number; width: number; height: number }

const boxOf = (el: Element | null | undefined): Box | null => {
  const r = el?.getBoundingClientRect()
  return r && r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null
}

/** Puts the actor on a box, no animation. */
function placeOn(el: HTMLElement, box: Box) {
  el.style.left = `${box.left}px`
  el.style.top = `${box.top}px`
  el.style.width = `${box.width}px`
}

/** Moves the actor from where it is to `to`: it is placed there, and played in from the old box (FLIP). */
function moveTo(el: HTMLElement, to: Box, ms: number, easing: string, signal: AbortSignal) {
  const from = boxOf(el) ?? to
  placeOn(el, to)
  const s = from.width / to.width
  // Scaled from the top-left corner, where the boxes are measured from.
  return play(
    el,
    [{ transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${s})` }, { transformOrigin: '0 0', transform: 'none' }],
    { duration: ms, easing, fill: 'none' },
    signal,
  )
}

/** A centred box for a print `vh` tall. */
function centre(vh: number): Box {
  const height = (window.innerHeight * vh) / 100
  const width = (height * 88) / 107
  return { left: (window.innerWidth - width) / 2, top: (window.innerHeight - height) / 2 - window.innerHeight * 0.03, width, height }
}

/**
 * The end of the case on the wall, played once, live. Solved: the culprit's print is pulled off the grid into the
 * middle of the room, red strings snap onto its tack, "Culpable" is stamped in brass and the tape comes off. Unsolved:
 * the lamp fails, a spotlight finds who did it, "Fue…" and the worn stamp. Either way the print then flies onto the end
 * board, where the report is read. Reduced motion: no moment, only the sound and the board fading in.
 */
export function FinaleMoment({ kind, culprit, onSwap, onDone }: Props) {
  const { t } = useTranslation()
  const actor = useRef<HTMLElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  const spot = useRef<HTMLDivElement>(null)
  const strings = useRef<SVGSVGElement>(null)
  const name = useRef<HTMLParagraphElement>(null)

  useChoreography(async (signal, reduced) => {
    const cell = document.querySelector<HTMLElement>(`.acc-grid [data-character-id="${CSS.escape(culprit.id)}"]`)
    const from = boxOf(cell)
    const el = actor.current
    if (reduced || !from || !el) {
      cue(kind === 'solved' ? 'solved' : 'sting', signal)
      onSwap()
      return
    }
    placeOn(el, from)
    const others = [...document.querySelectorAll<HTMLElement>('.acc-grid > li')].filter((li) => li !== cell)
    const stamp = el.querySelector('.finale-stamp')
    const stampIn = () => play(stamp, [{ opacity: 0, scale: 2.3 }, { opacity: 1, scale: 1 }], { duration: 340, easing: STAMP }, signal)
    if (cell) {
      cell.style.visibility = 'hidden'
      // Cut short (the wall left the accusation): the grid gets its print back.
      signal.addEventListener('abort', () => (cell.style.visibility = ''), { once: true })
    }

    if (kind === 'solved') {
      // The print is pulled off the board; everyone else steps back.
      cue('lift', signal)
      for (const li of others) void play(li, [{ opacity: 1, scale: 1, filter: 'none' }, { opacity: 0.25, scale: 0.92, filter: 'grayscale(1)' }], { duration: 600 }, signal)
      void play(dark.current, [{ opacity: 0 }, { opacity: 0.72 }], { duration: 700 }, signal)
      await moveTo(el, centre(58), 760, SNAP, signal)
      // Red strings from the edges of the room onto its tack.
      const box = boxOf(el)
      const lines = [...(strings.current?.querySelectorAll('line') ?? [])]
      if (box) {
        const tack = { x: box.left + box.width / 2, y: box.top + box.width * 0.075 }
        const W = window.innerWidth
        const H = window.innerHeight
        const ends = [
          [-20, H * 0.12], [W * 0.2, -20], [W + 20, H * 0.2], [W + 20, H * 0.78], [W * 0.82, H + 20], [-20, H * 0.7],
        ]
        lines.forEach((line, i) => {
          const [x, y] = ends[i % ends.length]
          line.setAttribute('x1', String(x))
          line.setAttribute('y1', String(y))
          line.setAttribute('x2', String(tack.x))
          line.setAttribute('y2', String(tack.y))
          const length = Math.hypot(tack.x - x, tack.y - y)
          line.style.strokeDasharray = `${length}`
          line.style.strokeDashoffset = `${length}`
          void play(line, [{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration: 170, delay: i * 75, easing: THROW }, signal)
          cue('string', signal, i * 75 + 150)
        })
      }
      await sleep(STRINGS * 75 + 200, signal)
      cue('stamp', signal)
      await stampIn()
      await play(el, [{ translate: '0 0' }, { translate: '-0.4rem 0.2rem' }, { translate: '0.3rem -0.1rem' }, { translate: '0 0' }], { duration: 220, easing: 'linear', fill: 'none' }, signal)
      cue('solved', signal)
      // The tape comes off the scene.
      const tape = [...document.querySelectorAll<HTMLElement>('.acc__tape')]
      tape.forEach((strip, i) => void play(strip, [{ translate: '0 0' }, { translate: `${i % 2 ? '' : '-'}260% 0` }], { duration: 700, delay: 500 + i * 120, easing: THROW }, signal))
      if (tape.length) cue('tapePeel', signal, 500)
      await sleep(1700, signal)
      void play(strings.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }, signal)
    } else {
      // The lamp fails; a spotlight finds who did it.
      cue('lampOut', signal)
      await play(
        dark.current,
        [{ opacity: 0 }, { opacity: 0.5 }, { opacity: 0.1 }, { opacity: 0.8 }, { opacity: 0.3 }, { opacity: 0.94 }],
        { duration: 950, easing: 'steps(1, end)' },
        signal,
      )
      const pool = spot.current
      const follow = (b: Box) => {
        if (!pool) return
        const d = b.height * 1.9
        pool.style.left = `${b.left + b.width / 2 - d / 2}px`
        pool.style.top = `${b.top + b.height / 2 - d / 2}px`
        pool.style.width = pool.style.height = `${d}px`
      }
      follow(from)
      cue('spotlight', signal)
      await play(pool, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' }, signal)
      await sleep(700, signal)
      const mid = centre(52)
      const spotFrom = boxOf(pool)
      follow(mid)
      const spotTo = boxOf(pool)
      if (spotFrom && spotTo) {
        const shift = `translate(${spotFrom.left - spotTo.left}px, ${spotFrom.top - spotTo.top}px) scale(${spotFrom.width / spotTo.width})`
        void play(pool, [{ transformOrigin: '0 0', transform: shift }, { transformOrigin: '0 0', transform: 'none' }], { duration: 900, fill: 'none' }, signal)
      }
      await moveTo(el, mid, 900, 'cubic-bezier(0.22, 1, 0.36, 1)', signal)
      const label = name.current
      if (label) {
        label.style.left = `${mid.left + mid.width / 2}px`
        label.style.top = `${mid.top + mid.height + window.innerHeight * 0.03}px`
      }
      cue('sting', signal)
      await play(label, [{ opacity: 0, translate: '-50% 1rem' }, { opacity: 1, translate: '-50% 0' }], { duration: 600 }, signal)
      await sleep(500, signal)
      cue('stamp', signal)
      await stampIn()
      await sleep(1400, signal)
      void play(label, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }, signal)
    }

    // The print goes up on the end board, beside the report.
    onSwap()
    await sleep(60, signal)
    const to = boxOf(document.querySelector('.fboard .finale-print'))
    void play(dark.current, [{ opacity: 0 }], { duration: 850 }, signal)
    void play(spot.current, [{ opacity: 0 }], { duration: 850 }, signal)
    if (to) {
      cue('lift', signal)
      await moveTo(el, to, 850, 'cubic-bezier(0.22, 1, 0.36, 1)', signal)
    }
  }, onDone)

  return (
    <div className={`finale-moment finale-moment--${kind}`} role="status" aria-live="polite">
      <div ref={dark} className="finale-moment__dark" />
      <div ref={spot} className="finale-moment__spot" />
      {kind === 'solved' && (
        <svg ref={strings} className="finale-moment__strings" aria-hidden="true">
          {Array.from({ length: STRINGS }, (_, i) => (
            <line key={i} />
          ))}
        </svg>
      )}
      <CulpritPrint ref={actor} kind={kind} name={culprit.name} imageUrl={culprit.imageUrl} />
      {kind === 'exhausted' && (
        <p ref={name} className="finale-moment__name" aria-hidden="true">
          <small>{t('finale.it')}</small>
          {culprit.name}
        </p>
      )}
      <p className="sr-only">{t(kind === 'solved' ? 'finale.announceSolved' : 'finale.announceUnsolved', { name: culprit.name })}</p>
    </div>
  )
}
