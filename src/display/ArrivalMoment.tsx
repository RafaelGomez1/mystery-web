import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CurrentStage } from '../api/client'
import { Teletype, type TeletypeLine } from '../components/Teletype'
import { flyValues, pad, printLines, showPrinted, tearOff, teletypeParts, useSkip, until, type TeletypeCue } from '../components/teletypeMotion'
import { cue, useChoreography } from './choreography'
import { play, sleep } from './motion'

/** The stage and the patrol come with the wall's first reads; a line still without its data past this is left out. */
export const ARRIVAL_READY_MS = 1500
/** Where each printed value lives in the stage band: the "to the header" flight lands on these. */
const TARGETS: Record<string, string> = { stage: '.band__chip--stage', title: '.band__title', patrol: '.band__badge span' }

/** The message, top to bottom. `stage`, `title` and `patrol` wait for their data. */
const ORDER = ['head', 'route', 'rule', 'stage', 'title', 'patrol', 'time', 'status', 'end']
const DATA_LINES = new Set(['stage', 'title', 'patrol'])

type Props = {
  /** The sound question is still up: the desk waits, the printer is silent. */
  held: boolean
  stage?: CurrentStage
  /** Lead plus detectives, as the band counts them. Undefined until the list is read. */
  detectives?: number
  onDone: () => void
}

/**
 * The way in to the wall, right after the display code is accepted. Central sends the case down the line: a teleprinter
 * types the stage, its title, the patrol on duty and the time, the message is torn off, and the values the stage band
 * shows lift off the paper and fly to their places in it, so the wall opens on exactly what the message announced. It
 * covers the wall's first reads. Any key or click skips it; reduced motion shows the printed sheet, then fades.
 */
export function ArrivalMoment({ held, stage, detectives, onDone }: Props) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const latest = useRef({ held })
  useLayoutEffect(() => {
    latest.current = { held }
  })
  const [time] = useState(() => new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date()))

  const lines: TeletypeLine[] = [
    { id: 'head', kind: 'head', label: t('display.arrival.head') },
    { id: 'route', label: t('display.arrival.route') },
    { id: 'rule', kind: 'rule' },
    ...(stage
      ? [
          { id: 'stage', label: pad(t('display.arrival.stage')), value: t('display.arrival.stageValue', { number: stage.number, total: stage.totalStages }), flyTo: 'stage' },
          { id: 'title', label: pad(t('display.arrival.title')), value: stage.title, flyTo: 'title' },
        ]
      : []),
    ...(detectives !== undefined ? [{ id: 'patrol', label: pad(t('display.arrival.patrol')), value: t('display.arrival.patrolValue', { count: detectives }), flyTo: 'patrol' }] : []),
    { id: 'time', label: pad(t('display.arrival.time')), value: time },
    { id: 'status', label: pad(t('display.arrival.status')), value: t('display.arrival.connected') },
    { id: 'end', label: t('display.arrival.end') },
  ]

  // Any key or click once the printer runs takes the wall straight to the board.
  const [running, setRunning] = useState(false)
  useSkip(running, onDone)

  useChoreography(async (signal, reduced) => {
    await until(() => !latest.current.held, signal)
    if (signal.aborted) return
    // Let the key that answered the sound question go by before listening for a skip.
    await sleep(80, signal)
    setRunning(true)
    const parts = teletypeParts(root)
    const voice: TeletypeCue = (name, seconds) => cue(name, signal, 0, seconds)

    if (reduced) {
      await showPrinted(parts.sheet, ORDER, { pending: DATA_LINES, readyMs: ARRIVAL_READY_MS }, signal)
      await sleep(1400, signal)
      await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }, signal)
      return
    }

    await printLines(parts.sheet, ORDER, { pending: DATA_LINES, readyMs: ARRIVAL_READY_MS, cue: voice }, signal)
    await tearOff(parts.sheet, signal, voice)
    await flyValues(parts, { target: (key) => (TARGETS[key] ? document.querySelector<HTMLElement>(TARGETS[key]) : null), cue: voice }, signal)
  }, onDone)

  return (
    <Teletype ref={root} lines={lines} brand={t('display.arrival.brand')}>
      {!held && (
        <p className="sr-only" role="status">
          {t('display.arrival.announce')}
        </p>
      )}
    </Teletype>
  )
}
