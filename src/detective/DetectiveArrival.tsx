import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Teletype, type TeletypeLine } from '../components/Teletype'
import { flyValues, pad, printLines, showPrinted, tearOff, teletypeParts, until, useInputBlock } from '../components/teletypeMotion'
import { play, sleep, useChoreography } from '../display/motion'

/** The posting order, top to bottom. The codename comes last, keyed out slowly. */
const ORDER = ['head', 'route', 'rule', 'status', 'time', 'orders', 'name', 'end']
/** A refusal: short, and it stays on the platen. */
const REFUSED = ['head', 'route', 'rule', 'status', 'reason', 'end']
const SLOW = new Set(['name'])

/** Why Central turned the pass down. Only a cut line is worth trying again. */
export type Refusal = 'invalid' | 'full' | 'network'

/** Where the join stands: the code is still being checked, it got in (with the codename, if any), or it was turned down. */
export type JoinOutcome = { kind: 'waiting' } | { kind: 'accepted'; name?: string } | { kind: 'refused'; reason: Refusal }

type Props = {
  outcome: JoinOutcome
  /** Where the codename lands: the welcome card's name. */
  target: RefObject<HTMLElement | null>
  /** The welcome card, brought up around the name as it flies. */
  reveal: RefObject<HTMLElement | null>
  /** After a cut line: the page sends the same code again and puts up a fresh machine. */
  onRetry: () => void
  onDone: () => void
}

/**
 * The way in for a Detective, from the first frame after the link opens: the Display's teletype, sent to one agent. The
 * machine comes up with blank paper and waits on the line (the print head blinking, the line lamp pulsing) while the code
 * is checked. Accepted, Central prints the posting order and keys the codename out last; the sheet is torn off and the
 * name flies into the welcome card underneath. Turned down, it prints why, the lamp goes red, the sheet stays on the
 * platen and what to do next is set in plain type under it. Silent: a link opened from a QR is not a tap, so the phone may
 * not play sound. Until a refusal is up it plays to the end: keys and taps do nothing meanwhile. Reduced motion shows the
 * printed sheet.
 */
export function DetectiveArrival({ outcome, target, reveal, onRetry, onDone }: Props) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const latest = useRef(outcome)
  useLayoutEffect(() => {
    latest.current = outcome
  })
  const [time] = useState(() => new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date()))
  // The machine's state as the choreography has drawn it: the lamp and the refusal follow the paper, not the request.
  const [state, setState] = useState<'waiting' | 'printing' | 'refused'>('waiting')
  useInputBlock(state !== 'refused')

  const refusal = outcome.kind === 'refused' ? outcome.reason : undefined
  const name = outcome.kind === 'accepted' ? outcome.name : undefined
  const head: TeletypeLine[] = [
    { id: 'head', kind: 'head', label: t('display.arrival.head') },
    { id: 'route', label: t('detective.arrival.route') },
    { id: 'rule', kind: 'rule' },
  ]
  const lines: TeletypeLine[] = refusal
    ? [
        ...head,
        { id: 'status', kind: 'red', label: pad(t('detective.arrival.status')), value: t('detective.arrival.refused') },
        { id: 'reason', label: pad(t('detective.arrival.reason')), value: t(`detective.arrival.${refusal}`) },
        { id: 'end', label: t('display.arrival.end') },
      ]
    : [
        ...head,
        { id: 'status', label: pad(t('detective.arrival.status')), value: t('detective.arrival.accepted') },
        { id: 'time', label: pad(t('display.arrival.time')), value: time },
        { id: 'orders', label: pad(t('detective.arrival.orders')), value: t('detective.arrival.ordersValue') },
        ...(name ? [{ id: 'name', kind: 'red' as const, label: pad(t('detective.arrival.agent')), value: name, flyTo: 'name' }] : []),
        { id: 'end', label: t('display.arrival.end') },
      ]

  useChoreography(async (signal, reduced) => {
    const parts = teletypeParts(root)
    // The desk covers the page from the first frame; the machine rolls up into view and waits on the line.
    if (!reduced) await play(parts.machine, [{ transform: 'translateY(60vh)' }, { transform: 'none' }], { duration: 520 }, signal)
    await until(() => latest.current.kind !== 'waiting', signal)
    if (signal.aborted) return
    setState('printing')

    if (latest.current.kind === 'refused') {
      if (reduced) showPrinted(parts.sheet, REFUSED)
      else await printLines(parts.sheet, REFUSED, {}, signal)
      if (signal.aborted) return
      if (parts.sheet) delete parts.sheet.dataset.torn
      setState('refused')
      // It stays up until the page takes it down: a retry mounts a new machine, nothing else ends it.
      await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
      return
    }

    if (reduced) {
      showPrinted(parts.sheet, ORDER)
      await sleep(1400, signal)
      await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }, signal)
      return
    }
    await printLines(parts.sheet, ORDER, { slow: SLOW }, signal)
    await tearOff(parts.sheet, signal)
    await flyValues(parts, { target: (key) => (key === 'name' ? target.current : null), reveal: reveal.current }, signal)
  }, onDone)

  const announce =
    outcome.kind === 'waiting'
      ? t('detective.join.checking')
      : outcome.kind === 'accepted'
        ? name
          ? t('detective.arrival.announceName', { name })
          : t('detective.arrival.announce')
        : ''

  return (
    <Teletype ref={root} lines={lines} brand={t('display.arrival.brand')} state={state}>
      <p className="sr-only" role="status">
        {announce}
      </p>
      {refusal && state === 'refused' && (
        <div className="teletype__refusal">
          <p className="teletype__refusal-text" role="alert">
            {t(`detective.arrival.${refusal}Text`)}
          </p>
          {refusal === 'network' && (
            // The one thing to do after a cut line: it takes focus, the page is otherwise empty.
            <button type="button" className="btn btn--primary" autoFocus onClick={onRetry}>
              {t('detective.join.retry')}
            </button>
          )}
        </div>
      )}
    </Teletype>
  )
}
