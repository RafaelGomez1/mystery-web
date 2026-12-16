import { useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { FinaleKind } from '../accusation/finaleModel'
import type { Character } from '../api/client'
import { CulpritPrint } from '../components/CulpritPrint'
import { cue, useChoreography } from './choreography'
import { play, sleep } from './motion'

/** A rubber stamp: fast in, a slight bounce on the paper. */
const STAMP = 'cubic-bezier(0.2, 0.9, 0.3, 1.15)'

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
 * The end of the case on the wall, played once, live, before the end board where the report is read. Reduced motion:
 * no moment, only the sound and the board fading in.
 */
export function FinaleMoment(props: Props) {
  return props.kind === 'solved' ? <SolvedTitle {...props} /> : <UnsolvedMoment {...props} />
}

/**
 * Solved: a film title card. The wall cuts to black, "Fue", the name, and it cuts back to the end board, where the
 * stamp lands on the print (finale.css). Only cuts, for TVs with weak graphics: nothing moves, nothing is measured,
 * and the end board is built behind the black.
 */
function SolvedTitle({ culprit, onSwap, onDone }: Props) {
  const { t } = useTranslation()
  const [step, setStep] = useState<'dark' | 'it' | 'name'>('dark')

  useChoreography(async (signal, reduced) => {
    if (reduced) {
      cue('solved', signal)
      onSwap()
      return
    }
    cue('lift', signal)
    // The black is on screen before the wall behind it changes.
    await sleep(100, signal)
    if (signal.aborted) return
    onSwap()
    await sleep(810, signal)
    if (signal.aborted) return
    setStep('it')
    for (let i = 0; i < 6; i++) cue('string', signal, i * 75)
    await sleep(500, signal)
    if (signal.aborted) return
    setStep('name')
    cue('stamp', signal)
    cue('solved', signal, 560)
    cue('tapePeel', signal, 1060)
    await sleep(2280, signal)
    cue('lift', signal)
    await sleep(40, signal)
  }, onDone)

  // The longest word always fits the width; a long full name wraps and steps down to fit the height.
  const word = Math.max(...culprit.name.split(/\s+/).map((w) => w.length), 1)
  return (
    <div className="finale-title" data-step={step} data-size={culprit.name.length > 22 ? 'sm' : undefined} style={{ '--word': word } as CSSProperties}>
      <p className="finale-title__card" aria-hidden="true">
        <span className="finale-title__it">{t('finale.it')}</span>
        <span className="finale-title__name">{culprit.name}</span>
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {t('finale.announceSolved', { name: culprit.name })}
      </p>
    </div>
  )
}

/**
 * Unsolved: the lamp fails, a spotlight finds who did it, "Fue…" and the worn stamp. The print then flies onto the end
 * board.
 */
function UnsolvedMoment({ kind, culprit, onSwap, onDone }: Props) {
  const { t } = useTranslation()
  const actor = useRef<HTMLElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  const spot = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLParagraphElement>(null)

  useChoreography(async (signal, reduced) => {
    const cell = document.querySelector<HTMLElement>(`.acc-grid [data-character-id="${CSS.escape(culprit.id)}"]`)
    const from = boxOf(cell)
    const el = actor.current
    if (reduced || !from || !el) {
      cue('sting', signal)
      onSwap()
      return
    }
    placeOn(el, from)
    const stamp = el.querySelector('.finale-stamp')
    const stampIn = () => play(stamp, [{ opacity: 0, scale: 2.3 }, { opacity: 1, scale: 1 }], { duration: 340, easing: STAMP }, signal)
    if (cell) {
      cell.style.visibility = 'hidden'
      // Cut short (the wall left the accusation): the grid gets its print back.
      signal.addEventListener('abort', () => (cell.style.visibility = ''), { once: true })
    }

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
    <div className="finale-moment" role="status" aria-live="polite">
      <div ref={dark} className="finale-moment__dark" />
      <div ref={spot} className="finale-moment__spot" />
      <CulpritPrint ref={actor} kind={kind} name={culprit.name} imageUrl={culprit.imageUrl} />
      <p ref={name} className="finale-moment__name" aria-hidden="true">
        <small>{t('finale.it')}</small>
        {culprit.name}
      </p>
      <p className="sr-only">{t('finale.announceUnsolved', { name: culprit.name })}</p>
    </div>
  )
}
