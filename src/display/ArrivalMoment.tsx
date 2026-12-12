import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CurrentStage } from '../api/client'
import { cue, useChoreography } from './choreography'
import { EASE, frames, play, settle, sleep } from './motion'

/** The stage and the patrol come with the wall's first reads; a line still without its data past this is left out. */
export const ARRIVAL_READY_MS = 1500
/** Typing speed of the teleprinter, per character. */
const CHAR_MS = 6
/** Where each printed value lives in the stage band: the "to the header" flight lands on these. */
const TARGETS = { stage: '.band__chip--stage', title: '.band__title', patrol: '.band__badge span' } as const
type Key = keyof typeof TARGETS

/** The message, top to bottom. `stage`, `title` and `patrol` wait for their data. */
const ORDER = ['head', 'route', 'rule', 'stage', 'title', 'patrol', 'time', 'status', 'end']
const DATA_LINES = new Set(['stage', 'title', 'patrol'])

type Line = { id: string; kind?: 'head' | 'rule'; label?: string; value?: string; key?: Key }

type Props = {
  /** The sound question is still up: the desk waits, the printer is silent. */
  held: boolean
  stage?: CurrentStage
  /** Lead plus detectives, as the band counts them. Undefined until the list is read. */
  detectives?: number
  onDone: () => void
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** Waits until `ready()` holds, the job is cancelled, or `timeout` passes. Resolves with whether it holds. */
async function until(ready: () => boolean, signal: AbortSignal, timeout = Infinity) {
  const start = Date.now()
  while (!ready() && !signal.aborted && Date.now() - start < timeout) await sleep(50, signal)
  return ready()
}

/** A label and its dot leader, padded so every value starts in the same column (labels up to 8 letters). */
const pad = (label: string) => `${label} ${'.'.repeat(Math.max(2, 10 - label.length))} `

/**
 * The way in to the wall, right after the display code is accepted. Central sends the case down the line: a teleprinter
 * types the stage, its title, the patrol on duty and the time, the message is torn off, and the values the stage band
 * shows lift off the paper and fly to their places in it, so the wall opens on exactly what the message announced. It
 * covers the wall's first reads. Any key or click skips it; reduced motion shows the printed sheet, then fades.
 */
export function ArrivalMoment({ held, stage, detectives, onDone }: Props) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const desk = useRef<HTMLDivElement>(null)
  const machine = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const latest = useRef({ held, onDone })
  useLayoutEffect(() => {
    latest.current = { held, onDone }
  })
  const [time] = useState(() => new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date()))

  const lines: Line[] = [
    { id: 'head', kind: 'head', label: t('display.arrival.head') },
    { id: 'route', label: t('display.arrival.route') },
    { id: 'rule', kind: 'rule' },
    ...(stage
      ? [
          { id: 'stage', label: pad(t('display.arrival.stage')), value: t('display.arrival.stageValue', { number: stage.number, total: stage.totalStages }), key: 'stage' as const },
          { id: 'title', label: pad(t('display.arrival.title')), value: stage.title, key: 'title' as const },
        ]
      : []),
    ...(detectives !== undefined ? [{ id: 'patrol', label: pad(t('display.arrival.patrol')), value: t('display.arrival.patrolValue', { count: detectives }), key: 'patrol' as const }] : []),
    { id: 'time', label: pad(t('display.arrival.time')), value: time },
    { id: 'status', label: pad(t('display.arrival.status')), value: t('display.arrival.connected') },
    { id: 'end', label: t('display.arrival.end') },
  ]

  // Any key or click once the printer runs takes the wall straight to the board.
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (!running) return
    const skip = () => latest.current.onDone()
    window.addEventListener('keydown', skip)
    window.addEventListener('pointerdown', skip)
    return () => {
      window.removeEventListener('keydown', skip)
      window.removeEventListener('pointerdown', skip)
    }
  }, [running])

  useChoreography(async (signal, reduced) => {
    const lineEl = (id: string) => sheet.current?.querySelector<HTMLElement>(`[data-line="${id}"]`) ?? null
    // The data lines wait for their reads; a line that never comes is left off the message.
    const fixed = (id: string) => !DATA_LINES.has(id)
    await until(() => !latest.current.held, signal)
    if (signal.aborted) return
    // Let the key that answered the sound question go by before listening for a skip.
    await sleep(80, signal)
    setRunning(true)

    if (reduced) {
      await until(() => ORDER.every((id) => fixed(id) || lineEl(id)), signal, ARRIVAL_READY_MS)
      for (const id of ORDER) lineEl(id)?.style.setProperty('display', 'grid')
      if (sheet.current) sheet.current.dataset.torn = ''
      await sleep(1400, signal)
      await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }, signal)
      return
    }

    // 1 · the message prints, a line at a time; each new line feeds the paper up
    for (const id of ORDER) {
      if (signal.aborted) return
      if (!fixed(id)) await until(() => Boolean(lineEl(id)), signal, ARRIVAL_READY_MS)
      const el = lineEl(id)
      if (!el) continue
      el.style.display = 'grid'
      const chars = Math.max(1, (el.textContent ?? '').length)
      const ms = id === 'rule' ? 120 : chars * CHAR_MS
      void play(sheet.current, [{ translate: '0 1.55em' }, { translate: '0 0' }], { duration: 90, easing: 'ease-out', fill: 'none' }, signal)
      cue('teletype', signal, 0, ms / 1000)
      await play(el, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: ms, easing: `steps(${chars}, end)`, fill: 'both' }, signal)
      await sleep(40, signal)
    }

    // 2 · torn off along the platen
    await sleep(250, signal)
    cue('tear', signal)
    if (sheet.current) sheet.current.dataset.torn = ''
    await play(sheet.current, [{ transform: 'none' }, { transform: 'translateY(-2rem) rotate(-1.2deg)' }], { duration: 260 }, signal)

    // 3 · the values the band shows lift off the paper and fly into it
    await flyToBand(sheet.current, layer.current, desk.current, machine.current, signal)
  }, onDone)

  return (
    <div ref={root} className="arrival">
      <div ref={desk} className="arrival__desk" />
      <div ref={machine} className="arrival__machine" aria-hidden="true">
        <div className="arrival__window">
          <div ref={sheet} className="arrival__sheet">
            {lines.map((line) =>
              line.kind === 'rule' ? (
                <p key={line.id} data-line={line.id} className="arrival__line arrival__line--rule" />
              ) : (
                <p key={line.id} data-line={line.id} className={`arrival__line${line.kind ? ` arrival__line--${line.kind}` : ''}`}>
                  <span>{line.label}</span>
                  {line.value !== undefined && (
                    <span className="arrival__value" data-key={line.key}>
                      {line.value}
                    </span>
                  )}
                </p>
              ),
            )}
          </div>
        </div>
        <div className="arrival__platen">
          <span>{t('display.arrival.brand')}</span>
        </div>
      </div>
      <div ref={layer} className="arrival__layer" aria-hidden="true" />
      {!held && (
        <p className="sr-only" role="status">
          {t('display.arrival.announce')}
        </p>
      )}
    </div>
  )
}

/**
 * The flight into the stage band. Each flyer is set in the band's own type at the band's size and starts scaled down
 * onto the printed value; as it lifts, the typewriter face crossfades into the band's face and turns brass, and it
 * lands at scale 1 exactly where the band's text sits, which then shows. Meanwhile the room comes up behind and the
 * printer drops away.
 */
async function flyToBand(sheet: HTMLElement | null, layer: HTMLElement | null, desk: HTMLElement | null, machine: HTMLElement | null, signal: AbortSignal) {
  const values = [...(sheet?.querySelectorAll<HTMLElement>('.arrival__value[data-key]') ?? [])]
  const pairs = values
    .map((value) => ({ value, target: document.querySelector<HTMLElement>(TARGETS[value.dataset.key as Key]) }))
    .filter((p): p is { value: HTMLElement; target: HTMLElement } => Boolean(p.target && p.target.getBoundingClientRect().width > 0))
  const FLIGHT = 900
  const stagger = (i: number) => i * 0.06
  signal.addEventListener('abort', () => pairs.forEach(({ target }) => settle(target)), { once: true })

  // These are the lines that matter: the printer underlines them.
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--c-stamp-ink').trim() || 'currentColor'
  values.forEach((v) => void play(v, [{ boxShadow: 'inset 0 -0.14em 0 transparent' }, { boxShadow: `inset 0 -0.14em 0 ${ink}` }], { duration: 220 }, signal))
  await sleep(450, signal)
  if (signal.aborted) return
  // The band's own text stays hidden until its flyer is about to land on it, then takes over from it.
  pairs.forEach(({ target }, i) => {
    const land = Math.min(0.98, stagger(i) + 0.75 * (1 - 0.12))
    void play(target, [{ opacity: 0 }, { opacity: 0, offset: land }, { opacity: 1 }], { duration: FLIGHT, easing: 'linear' }, signal)
  })

  const flyers = pairs.map(({ value, target }) => {
    const from = value.getBoundingClientRect()
    const to = target.getBoundingClientRect()
    const vs = getComputedStyle(value)
    const ts = getComputedStyle(target)
    const el = document.createElement('span')
    el.className = 'arrival__flyer'
    el.style.left = `${from.left}px`
    el.style.top = `${from.top + from.height / 2}px`
    el.style.fontSize = ts.fontSize
    const paper = document.createElement('i')
    paper.textContent = value.textContent
    paper.style.fontFamily = vs.fontFamily
    paper.style.fontWeight = vs.fontWeight
    const band = document.createElement('i')
    band.textContent = target.textContent
    band.style.fontFamily = ts.fontFamily
    band.style.fontWeight = ts.fontWeight
    band.style.letterSpacing = ts.letterSpacing
    band.style.opacity = '0'
    el.append(paper, band)
    layer?.append(el)
    value.style.visibility = 'hidden'
    const s0 = (parseFloat(vs.fontSize) || 16) / (parseFloat(ts.fontSize) || 16)
    return { el, paper, band, from, to, s0 }
  })
  cue('paper', signal)
  void play(desk, [{ opacity: 1 }, { opacity: 0 }], { duration: FLIGHT * 0.6, easing: EASE }, signal)
  void play(machine, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(70vh)', opacity: 0 }], { duration: FLIGHT, easing: 'cubic-bezier(0.5, 0, 0.6, 1)' }, signal)
  await frames(FLIGHT, signal, (t) => {
    flyers.forEach(({ el, paper, band, from, to, s0 }, i) => {
      const k = easeInOut(clamp01((t - stagger(i)) / (1 - 0.12)))
      const dx = (to.left - from.left) * k
      const dy = (to.top + to.height / 2 - (from.top + from.height / 2)) * k
      el.style.transform = `translate(${dx}px, ${dy}px) translateY(-50%) scale(${s0 + (1 - s0) * k})`
      const swap = easeOut(clamp01((k - 0.08) / 0.3))
      paper.style.opacity = String(1 - swap)
      band.style.opacity = String(swap)
      el.style.color = k < 0.08 ? 'var(--c-manila-ink)' : 'var(--c-brass)'
      el.style.opacity = String(1 - clamp01((k - 0.85) / 0.15))
    })
  })
  for (const f of flyers) f.el.remove()
  await sleep(250, signal)
}
