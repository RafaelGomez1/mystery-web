import { useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Teletype, type TeletypeLine } from '../components/Teletype'
import { flyValues, pad, printLines, showPrinted, tearOff, teletypeParts, useInputBlock } from '../components/teletypeMotion'
import { play, sleep, useChoreography } from '../display/motion'

/** The posting order, top to bottom. The codename comes last, keyed out slowly. */
const ORDER = ['head', 'route', 'rule', 'status', 'time', 'orders', 'name', 'end']
const SLOW = new Set(['name'])

type Props = {
  /** The codename the server picked; a nameless member gets the order without it. */
  name?: string
  /** Where the codename lands: the welcome card's name. */
  target: RefObject<HTMLElement | null>
  /** The welcome card, brought up around the name as it flies. */
  reveal: RefObject<HTMLElement | null>
  onDone: () => void
}

/**
 * The way in for a Detective, right after the invite is accepted: the Display's teletype, sent to one agent. Central
 * prints the posting order (accepted, the time, the orders) and keys the codename out last; the sheet is torn off and
 * the name flies into the welcome card underneath, which comes up around it. Silent: the phone has no sound question.
 * It always plays to the end: keys and taps do nothing meanwhile. Reduced motion shows the printed sheet, then fades.
 */
export function DetectiveArrival({ name, target, reveal, onDone }: Props) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const [time] = useState(() => new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date()))
  useInputBlock(true)

  const lines: TeletypeLine[] = [
    { id: 'head', kind: 'head', label: t('display.arrival.head') },
    { id: 'route', label: t('detective.arrival.route') },
    { id: 'rule', kind: 'rule' },
    { id: 'status', label: pad(t('detective.arrival.status')), value: t('detective.arrival.accepted') },
    { id: 'time', label: pad(t('display.arrival.time')), value: time },
    { id: 'orders', label: pad(t('detective.arrival.orders')), value: t('detective.arrival.ordersValue') },
    ...(name ? [{ id: 'name', kind: 'red' as const, label: pad(t('detective.arrival.agent')), value: name, flyTo: 'name' }] : []),
    { id: 'end', label: t('display.arrival.end') },
  ]

  useChoreography(async (signal, reduced) => {
    const parts = teletypeParts(root)
    if (reduced) {
      await showPrinted(parts.sheet, ORDER, {}, signal)
      await sleep(1400, signal)
      await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }, signal)
      return
    }
    // The desk covers the welcome from the first frame (the name must not show early); the machine rolls up into view.
    await play(parts.machine, [{ transform: 'translateY(60vh)' }, { transform: 'none' }], { duration: 520 }, signal)
    await printLines(parts.sheet, ORDER, { slow: SLOW }, signal)
    await tearOff(parts.sheet, signal)
    await flyValues(parts, { target: (key) => (key === 'name' ? target.current : null), reveal: reveal.current }, signal)
  }, onDone)

  return (
    <Teletype ref={root} lines={lines} brand={t('display.arrival.brand')}>
      <p className="sr-only" role="status">
        {name ? t('detective.arrival.announceName', { name }) : t('detective.arrival.announce')}
      </p>
    </Teletype>
  )
}
