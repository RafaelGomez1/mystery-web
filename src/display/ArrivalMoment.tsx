import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CurrentStage } from '../api/client'
import { Teletype, type TeletypeLine } from '../components/Teletype'
import { feedLines, flyValues, pad, showPrinted, tearOff, teletypeParts, useInputBlock, until, type TeletypeCue } from '../components/teletypeMotion'
import { cue, useChoreography } from './choreography'
import { calm, play, sleep } from './motion'
import { measured } from './perf'

/** The printer waits this long for the wall behind it; then it prints without the lines whose data has not come. */
export const ARRIVAL_READY_MS = 3000
/** And this long for the TV to be done with whatever answering the sound question set off. */
const CALM_MS = 600
/** Where each printed value lives in the stage band: the "to the header" flight lands on these. */
const TARGETS: Record<string, string> = { stage: '.band__chip--stage', title: '.band__title', patrol: '.band__badge span' }

/** The message, top to bottom. `stage`, `title` and `patrol` come with the wall's first reads. */
const ORDER = ['head', 'route', 'rule', 'stage', 'title', 'patrol', 'time', 'status', 'end']

type Props = {
  /** The sound question is still up: the desk waits, the printer is silent. */
  held: boolean
  /** The wall behind is read and drawn: the ticket has the TV to itself. */
  ready: boolean
  stage?: CurrentStage
  /** Lead plus detectives, as the band counts them. Undefined until the list is read. */
  detectives?: number
  onDone: () => void
}

/**
 * The way in to the wall, right after the display code is accepted. Central sends the case down the line: a teleprinter
 * prints the stage, its title, the patrol on duty and the time, the message is torn off, and the values the stage band
 * shows lift off the paper and fly to their places in it, so the wall opens on exactly what the message announced. It
 * covers the wall's first reads. It always plays to the end: keys and clicks do nothing meanwhile. Reduced motion
 * shows the printed sheet, then fades.
 */
export function ArrivalMoment({ held, ready, stage, detectives, onDone }: Props) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const latest = useRef({ held, ready })
  useLayoutEffect(() => {
    latest.current = { held, ready }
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

  // Not while the sound question is up: it takes a key or a tap.
  useInputBlock(!held)

  useChoreography(async (signal, reduced) => {
    await until(() => !latest.current.held, signal)
    await until(() => latest.current.ready, signal, ARRIVAL_READY_MS)
    if (signal.aborted) return
    const parts = teletypeParts(root)
    const voice: TeletypeCue = (name, seconds) => cue(name, signal, 0, seconds)

    if (reduced) {
      showPrinted(parts.sheet, ORDER)
      await sleep(1400, signal)
      await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }, signal)
      return
    }

    await calm(signal, CALM_MS)
    await measured('ticketPrint', () => feedLines(parts.sheet, ORDER, voice, signal))
    await measured('ticketFly', async () => {
      await tearOff(parts.sheet, signal, voice)
      await flyValues(parts, { target: (key) => (TARGETS[key] ? document.querySelector<HTMLElement>(TARGETS[key]) : null), cue: voice }, signal)
    })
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
