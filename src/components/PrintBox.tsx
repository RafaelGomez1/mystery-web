import { useId, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { buildPrint, FINGER } from './fingerprint'

/**
 * - `scan`: the default loader: the print draws in, then the scan line sweeps (a calm loop).
 * - `draw`: the print draws in, no scan (sign-in: the print is being taken).
 * - `match`: scan plus blinking marks on ridge endings (sign-in: compared against the archive).
 * - `identified`: the print goes brass, the marks lock and the stamp lands.
 * - `frozen`: the wait ran past its limit; the print dims and stops.
 * - `blank`: no print taken yet, only its ghost (sign-in, before the Lead presses Google).
 */
export type PrintMode = 'scan' | 'draw' | 'match' | 'identified' | 'frozen' | 'blank'

const PRINT = buildPrint()
/** A remount within this window (one loader handing over to the next) continues the print instead of redrawing it. */
const CONTINUE_MS = 1500
const clock = { start: 0, leftAt: -Infinity }

/** The fingerprint lightbox shared by every full-screen loader. Decorative: the panel's title carries the state. */
export function PrintBox({ mode }: { mode: PrintMode }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const clipId = useId()
  // A blank print (sign-in) has nothing to continue: when it is taken later, it must draw from the start.
  const blankAtMount = useRef(mode === 'blank')

  // Loaders follow each other across routes (callback -> gate, page download -> its data), so this remounts. Offset
  // the animations by the time already spent so the print keeps drawing where it left off.
  useLayoutEffect(() => {
    const now = performance.now()
    if (blankAtMount.current || now - clock.leftAt > CONTINUE_MS) clock.start = now
    ref.current?.style.setProperty('--elapsed', `${Math.round(now - clock.start)}ms`)
    return () => {
      clock.leftAt = performance.now()
    }
  }, [])

  const marks = mode === 'match' || mode === 'identified'
  return (
    <div ref={ref} className="printbox" data-mode={mode} aria-hidden="true">
      <svg className="printbox__print" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid meet">
        <defs>
          <clipPath id={clipId}>
            <ellipse cx={FINGER.cx} cy={FINGER.cy} rx={FINGER.rx} ry={FINGER.ry} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {PRINT.ridges.map((r, i) => (
            <path key={i} className="printbox__ridge" d={r.d} pathLength={1} style={{ '--d': `${r.delay}ms` } as CSSProperties} />
          ))}
        </g>
        {marks &&
          PRINT.marks.map((m) => (
            <g key={`${m.x},${m.y}`} className="printbox__mark" style={{ '--d': `${m.delay}ms` } as CSSProperties}>
              <circle cx={m.x} cy={m.y} r={5} />
              <line x1={m.x + 4} y1={m.y - 4} x2={m.x + 10} y2={m.y - 10} />
            </g>
          ))}
      </svg>
      <span className="printbox__scan" />
      <span className="printbox__ticks" />
      {mode === 'identified' && <span className="printbox__stamp">{t('print.stamp')}</span>}
      <span className="printbox__ref">
        <span>{t('print.card')}</span>
        <span>{t('print.index')}</span>
      </span>
    </div>
  )
}
