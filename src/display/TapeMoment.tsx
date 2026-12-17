import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { TYPE_PER_SECOND } from '../accusation/finaleModel'
import type { CurrentStage } from '../api/client'
import { Tape } from '../components/Tape'
import { ANSWER_MS, paragraphs, solutionPace, type MomentKind } from './displayModel'
import { cue, useChoreography } from './choreography'
import { frames, landed, play, sleep } from './motion'
import { sound } from './sound'

/** The event arrives before the refetch brings the new stage or the solution; past this the moment is skipped. */
export const MOMENT_READY_MS = 1500

/** Overshoots a little: tape snapping taut, a strip slapped on. */
const SNAP = 'cubic-bezier(0.25, 1.45, 0.45, 1)'
/** Accelerates into the wall: a strip thrown across. */
const THROW = 'cubic-bezier(0.5, 0, 0.75, 0)'


/** A jagged tear down the middle of a strip, as polygon points (x%, y%). */
const TEAR = Array.from({ length: 9 }, (_, i) => [50 + (i % 2 ? 1.1 : -1.1) + Math.sin(i * 2.3) * 0.5, (i / 8) * 100] as const)
const polygon = (points: readonly (readonly [number, number])[]) => `polygon(${points.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(', ')})`
const LEFT_HALF = polygon([[0, 0], ...TEAR, [0, 100]])
const RIGHT_HALF = polygon([[100, 0], ...TEAR, [100, 100]])

type Props = {
  kind: MomentKind
  stage?: CurrentStage
  /** For an unlock: the stage the wall showed when the event came. The moment waits for the next one. */
  fromStageId?: string
  /** Shown on the accusation strip. */
  attemptsLeft: number
  /**
   * The wall may change behind the moment from here on: the tape is across it, still, and the dark lets nothing
   * through. Not called for the solution, which changes nothing.
   */
  onReveal?: () => void
  onDone: () => void
}

/**
 * The three tape moments over the whole wall: a barrier torn open on a new stage, the solution's sheet peeled
 * open (its walkthrough then typed out), and the scene taped off when the accusation begins. Like a text from the Comisario,
 * nothing shows until the state holds what the moment says; past `MOMENT_READY_MS` it is skipped.
 */
export function TapeMoment({ kind, stage, fromStageId, attemptsLeft, onReveal, onDone }: Props) {
  const ready = kind === 'accusation' || (kind === 'solution' ? Boolean(stage?.solution) : Boolean(stage && stage.id !== fromStageId))

  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => {
      console.warn(`Tape moment skipped: the ${kind} data did not arrive in ${MOMENT_READY_MS} ms`)
      onDone()
    }, MOMENT_READY_MS)
    return () => clearTimeout(timer)
  }, [ready, kind, onDone])

  if (!ready) return null
  if (kind === 'accusation') return <AccusationMoment attemptsLeft={attemptsLeft} onReveal={onReveal} onDone={onDone} />
  // `ready` guarantees the stage for the other two.
  const current = stage as CurrentStage
  return kind === 'unlock' ? <UnlockMoment stage={current} onReveal={onReveal} onDone={onDone} /> : <SolutionMoment stage={current} onDone={onDone} />
}


/* ---------- stage unlocked: a barrier pulled taut, then torn open on the new stage ---------- */

/** How long the strip is held taut before it hums. The new stage and its evidences go up behind it meanwhile. */
const TAUT_MS = 350
/** A TV that is late drawing the strip is waited for, up to this. */
const LATE_MS = 1300

function UnlockMoment({ stage, onReveal, onDone }: { stage: CurrentStage; onReveal?: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const dim = useRef<HTMLDivElement>(null)
  const barrier = useRef<HTMLDivElement>(null)
  const left = useRef<HTMLDivElement>(null)
  const right = useRef<HTMLDivElement>(null)
  const reveal = useRef<HTMLDivElement>(null)
  const tape = t('display.moment.tapeUnlock')

  useChoreography(async (signal, reduced) => {
    const uncover = () => {
      if (!signal.aborted) onReveal?.()
    }
    if (reduced) {
      // Already torn and hanging at the sides; the new stage fades in.
      left.current?.style.setProperty('transform', 'translateX(-15%) rotate(9deg)')
      right.current?.style.setProperty('transform', 'translateX(15%) rotate(-9deg)')
      for (const el of [reveal.current, barrier.current]) void play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
      await play(dim.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
      await landed([dim.current], LATE_MS, signal)
      uncover()
      await sleep(2100, signal)
    } else {
      void play(dim.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }, signal)
      cue('tapeStretch', signal)
      await play(barrier.current, [{ translate: '-120% 0' }, { translate: '0 0' }], { duration: 520, easing: SNAP }, signal)
      // Changing the wall is the heaviest work of the moment: it is done while nothing moves.
      await landed([dim.current, barrier.current], LATE_MS, signal)
      uncover()
      await sleep(TAUT_MS, signal)
      // It hums under tension, then tears at the middle: both halves recoil and fall from their anchors.
      await play(barrier.current, [{ translate: '0 0' }, { translate: '0 -0.18rem' }, { translate: '0 0.14rem' }, { translate: '0 -0.06rem' }, { translate: '0 0' }], { duration: 300, easing: 'linear' }, signal)
      cue('tapeRip', signal)
      const fall = { duration: 760, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }
      void play(left.current, [{ transform: 'none' }, { transform: 'translateX(-16%) rotate(11deg)', offset: 0.55 }, { transform: 'translateX(-15%) rotate(9deg)' }], fall, signal)
      void play(right.current, [{ transform: 'none' }, { transform: 'translateX(16%) rotate(-11deg)', offset: 0.55 }, { transform: 'translateX(15%) rotate(-9deg)' }], fall, signal)
      void play(reveal.current, [{ opacity: 0, clipPath: 'inset(48% 50% 48% 50%)', scale: '0.96' }, { opacity: 1, clipPath: 'inset(-10% -10% -10% -10%)', scale: '1' }], { duration: 620, delay: 60 }, signal)
      await sleep(1900, signal)
    }
    await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }, signal)
  }, onDone, 'unlock')

  return (
    <div ref={root} className="moment moment--unlock" role="status" aria-live="polite">
      <div ref={dim} className="moment__dim" />
      <div ref={reveal} className="moment__reveal">
        <p className="moment__num">
          {t('display.moment.stage')} <b>{String(stage.number).padStart(2, '0')}</b>
        </p>
        <h2 className="moment__title">{stage.title}</h2>
        <p className="moment__meta">{t('display.moment.unlockMeta', { total: stage.totalStages })}</p>
      </div>
      <div ref={barrier} className="moment__barrier">
        <Tape ref={left} className="moment__half moment__half--left" style={{ clipPath: LEFT_HALF }} text={tape} />
        <Tape ref={right} className="moment__half moment__half--right" style={{ clipPath: RIGHT_HALF }} text={tape} />
      </div>
      <p className="sr-only">{t('display.moment.announceUnlock', { number: stage.number, total: stage.totalStages, title: stage.title })}</p>
    </div>
  )
}

/* ---------- solution revealed: the sheet arrives sealed, both strips are peeled off ---------- */

function SolutionMoment({ stage, onDone }: { stage: CurrentStage; onDone: () => void }) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const dim = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const answer = useRef<HTMLParagraphElement>(null)
  const walkBox = useRef<HTMLDivElement>(null)
  const timer = useRef<HTMLSpanElement>(null)
  const sealA = useRef<HTMLDivElement>(null)
  const sealB = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const solution = stage.solution ?? ''
  const walk = paragraphs(stage.walkthrough)
  const question = 'text' in stage.challenge ? stage.challenge.text : undefined
  const tape = t('display.moment.tapeSolution')

  useChoreography(async (signal, reduced) => {
    const box = walkBox.current
    // The larger type first; one step down only when the text does not fit this screen under this answer.
    if (box && overflows(box)) box.dataset.size = 'sm'
    const pace = solutionPace(walk, box !== null && overflows(box))
    if (reduced) {
      // Hidden, not removed: these nodes belong to React.
      sealA.current?.style.setProperty('display', 'none')
      sealB.current?.style.setProperty('display', 'none')
      // Nothing runs down without motion: a still bar would say nothing.
      timer.current?.style.setProperty('display', 'none')
      answer.current?.style.setProperty('opacity', '1')
      void play(dim.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
      await play(sheet.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
    } else {
      void play(dim.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }, signal)
      // The sealed sheet is slapped up on the wall, its two strips with it.
      cue('tapeSlap', signal)
      void play(sheet.current, [{ opacity: 0, translate: '0 -3%', scale: '1.03' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: 420 }, signal)
      void play(sealA.current, [{ opacity: 0, scale: '1.08' }, { opacity: 1, scale: '1' }], { duration: 260, delay: 80, easing: SNAP }, signal)
      await play(sealB.current, [{ opacity: 0, scale: '1.08' }, { opacity: 1, scale: '1' }], { duration: 260, delay: 200, easing: SNAP }, signal)
      await sleep(380, signal)
      await peel(sealA.current, 'ltr', 640, signal)
      await peel(sealB.current, 'rtl', 600, signal)
      void play(answer.current, [{ opacity: 0, translate: '0 0.6rem' }, { opacity: 1, translate: '0 0' }], { duration: 480 }, signal)
    }
    // The answer alone, the walkthrough told, then time to read it whole; the bar runs down over all of it.
    // OK, Esc or the button closes it sooner.
    const ends = Date.now() + pace.total
    if (!reduced) void play(timer.current, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: pace.total, easing: 'linear' }, signal)
    if (box) {
      await sleep(ANSWER_MS, signal)
      await tell(box, walk, pace.paragraphs, reduced, signal)
    }
    await sleep(ends - Date.now(), signal)
    await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }, signal)
  }, onDone, 'solution')

  // The moment owns focus while it is up (OK on a remote closes it) and hands it back after.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    close.current?.focus({ preventScroll: true })
    return () => {
      if (before?.isConnected) before.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault()
        onDone()
      }
      // Once told, a text longer than the sheet can be read back with the arrows; OK stays on the button.
      const box = walkBox.current
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && box?.dataset.told !== undefined && overflows(box)) {
        e.preventDefault()
        box.scrollTop += (e.key === 'ArrowUp' ? -0.6 : 0.6) * box.clientHeight
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDone])

  return (
    <div ref={root} className="moment moment--solution" role="status" aria-live="polite" data-remote-scope>
      <div ref={dim} className="moment__dim" />
      <div className="moment__sol">
        <article ref={sheet} className="moment__sheet" aria-labelledby="moment-solution">
          <header className="moment__head">
            <p className="moment__label">{t('display.moment.solutionLabel', { number: stage.number, total: stage.totalStages })}</p>
            {question && <p className="moment__q">{question}</p>}
          </header>
          <div className="moment__body">
            <p ref={answer} className="moment__answer" id="moment-solution">
              {solution}
            </p>
            {walk.length > 0 && (
              <section className="moment__how" aria-label={t('display.moment.how')}>
                {/* Assistive tech gets the whole text once; the one typed out is for the room. */}
                <div className="sr-only">
                  {walk.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
                <div ref={walkBox} className="moment__walk" aria-hidden="true">
                  {walk.map((p, i) => (
                    <p key={i}>
                      <span />
                      <span className="moment__rest">{p}</span>
                    </p>
                  ))}
                </div>
              </section>
            )}
          </div>
          <footer className="moment__foot">
            <button ref={close} type="button" className="btn btn--secondary moment__close" onClick={onDone}>
              {t('display.moment.close')}
            </button>
          </footer>
          <span ref={timer} className="moment__timer" aria-hidden="true" />
        </article>
        <div ref={sealA} className="moment__seal moment__seal--a">
          <Tape text={tape} />
          <i className="moment__curl" />
        </div>
        <div ref={sealB} className="moment__seal moment__seal--b">
          <Tape text={tape} />
          <i className="moment__curl" />
        </div>
      </div>
    </div>
  )
}

const overflows = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1

/**
 * Types the walkthrough out, a paragraph at a time, each in the time `pace` gives it. The text still to come already
 * holds its place unseen, so the sheet never grows and no line rewraps. Typed by the clock: a slow TV types in bigger
 * steps instead of falling behind the timer bar. Without motion the paragraphs fade in one by one.
 */
async function tell(box: HTMLElement, walk: readonly string[], pace: readonly number[], reduced: boolean, signal: AbortSignal) {
  for (const [i, text] of walk.entries()) {
    const start = Date.now()
    const p = box.children[i]
    const [told, rest] = p.children
    const upTo = (n: number) => {
      told.textContent = text.slice(0, n)
      rest.textContent = text.slice(n)
      follow(box, told)
    }
    if (reduced) {
      upTo(text.length)
      void play(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 }, signal)
    } else {
      told.className = 'moment__told'
      let keys = 0
      for (let n = 0; n < text.length; ) {
        n = Math.min(text.length, Math.max(n + 1, Math.floor(((Date.now() - start) / 1000) * TYPE_PER_SECOND)))
        upTo(n)
        if (Math.floor(n / 3) > keys) {
          keys = Math.floor(n / 3)
          sound.play('key')
        }
        await sleep(1000 / TYPE_PER_SECOND, signal)
        if (signal.aborted) return
      }
      told.className = ''
    }
    await sleep(pace[i] - (Date.now() - start), signal)
    if (signal.aborted) return
  }
  box.dataset.told = ''
}

/** Keeps the line being told in view, with some air under it. */
function follow(box: HTMLElement, told: Element) {
  const line = [...told.getClientRects()].at(-1)
  if (!line) return
  const over = line.bottom + line.height / 2 - box.getBoundingClientRect().bottom
  if (over > 0) box.scrollTop += over
}

/** Peels a strip off from one end: the tape is uncovered behind the curl that rides the peel front, then it is gone. */
async function peel(seal: HTMLDivElement | null, dir: 'ltr' | 'rtl', ms: number, signal: AbortSignal) {
  const strip = seal?.querySelector<HTMLElement>('.tape')
  const curl = seal?.querySelector<HTMLElement>('.moment__curl')
  if (!seal || !strip || !curl) return sleep(ms, signal)
  cue('tapePeel', signal, 0, ms / 1000)
  curl.dataset.dir = dir
  curl.style.opacity = '1'
  await frames(ms, signal, (t) => {
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    const p = e * 100
    strip.style.clipPath = dir === 'ltr' ? `inset(-30% 0 -30% ${p}%)` : `inset(-30% ${p}% -30% 0)`
    curl.style.left = `${dir === 'ltr' ? p : 100 - p}%`
    curl.style.scale = `1 ${1 + Math.sin(t * Math.PI) * 0.25}`
  })
  // A cancelled run (unmounted, or StrictMode's first pass) leaves the DOM to the run that replaced it.
  if (!signal.aborted) seal.style.visibility = 'hidden'
}

/* ---------- accusation begins: the scene is taped off, one wide strip says it ---------- */

const STRIPS = [
  { y: 16, r: -7, from: -1 },
  { y: 78, r: 5, from: 1 },
  { y: 34, r: 11, from: -1 },
  { y: 66, r: -10, from: 1 },
  { y: 6, r: 3, from: 1 },
  { y: 92, r: -4, from: -1 },
] as const

/** How long the wide strip stands still, to be read. The suspects go up behind it meanwhile. */
const STILL_MS = 1500

function AccusationMoment({ attemptsLeft, onReveal, onDone }: { attemptsLeft: number; onReveal?: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const dim = useRef<HTMLDivElement>(null)
  const seal = useRef<HTMLDivElement>(null)
  const hero = useRef<HTMLDivElement>(null)
  const tape = t('display.moment.tapeScene')

  useChoreography(async (signal, reduced) => {
    const reveal = () => {
      if (!signal.aborted) onReveal?.()
    }
    const strips = [...(seal.current?.querySelectorAll<HTMLElement>('.moment__strip') ?? [])]
    if (reduced) {
      hero.current?.style.setProperty('opacity', '1')
      void play(dim.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
      await play(seal.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
      await Promise.all([landed([dim.current], STILL_MS, signal).then(reveal), sleep(2400, signal)])
    } else {
      void play(dim.current, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 300 }, signal)
      // Six strips slap across, alternating sides, a beat apart.
      strips.forEach((el, i) => {
        void play(el, [{ opacity: 1, translate: `${STRIPS[i].from * 120}% 0` }, { opacity: 1, translate: '0 0' }], { duration: 230, delay: i * 150, easing: THROW }, signal)
        cue('tapeSlap', signal, i * 150 + 120)
      })
      await sleep(STRIPS.length * 150 + 160, signal)
      // The wide strip lands last and hard.
      void play(dim.current, [{ opacity: 0.85 }, { opacity: 1 }], { duration: 200 }, signal)
      cue('tapeThud', signal)
      await play(hero.current, [{ opacity: 1, scale: '1.35', rotate: '-2deg' }, { opacity: 1, scale: '1', rotate: '-1.2deg' }], { duration: 300, easing: 'cubic-bezier(0.55, 0, 0.6, 1.3)' }, signal)
      // Changing the board is the heaviest work of the moment: it is done while nothing moves.
      await Promise.all([landed([dim.current, hero.current], STILL_MS - 200, signal).then(reveal), sleep(STILL_MS, signal)])
      // The strips come down the way they went up; the suspects are behind them.
      strips.forEach((el, i) => void play(el, [{ translate: '0 0' }, { translate: `${STRIPS[i].from * 120}% 0` }], { duration: 260, delay: i * 40, easing: THROW }, signal))
      await sleep(160, signal)
    }
    await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 380 }, signal)
  }, onDone, 'accusation')

  return (
    <div ref={root} className="moment moment--accusation" role="status" aria-live="polite">
      <div ref={dim} className="moment__dim" />
      <div ref={seal} className="moment__seal-all">
        {STRIPS.map((s, i) => (
          <Tape key={i} className="moment__strip" style={{ top: `${s.y}%`, rotate: `${s.r}deg` }} text={tape} />
        ))}
        <Tape ref={hero} className="moment__hero">
          <div className="moment__hero-text">
            <strong>{t('display.moment.accusationTitle')}</strong>
            <small>{t('display.moment.accusationText', { count: attemptsLeft })}</small>
          </div>
        </Tape>
      </div>
      <p className="sr-only">{t('display.moment.announceAccusation', { count: attemptsLeft })}</p>
    </div>
  )
}
