import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { buildPrint, FINGER } from './fingerprint'

/**
 * - `print`: Auth0 is finishing the sign-in (callback, session restore): the print is taken.
 * - `match`: the API is registering the user: the print is compared against the archive.
 * - `enter`: identified; the desk is opening (a short beat before the case list).
 * - `stalled`: the wait ran past the limit; the print freezes and the actions offer a way out.
 */
export type IdentityPhase = 'print' | 'match' | 'enter' | 'stalled'

type Props = { phase: IdentityPhase; children?: ReactNode }

const PRINT = buildPrint()
const STEPS = ['print', 'match', 'enter'] as const
/** A remount within this window (callback -> session gate) continues the animation instead of restarting it. */
const CONTINUE_MS = 1500
const clock = { start: 0, leftAt: -Infinity }

/**
 * The sign-in handoff, from the callback to the case list: one fingerprint check that follows the real states.
 * The print and its marks are decorative; the title, text and steps carry the state for assistive tech.
 */
export function IdentityCheck({ phase, children }: Props) {
  const { t } = useTranslation()
  const ref = useRef<HTMLElement>(null)
  const clipId = useId()

  // Callback and session gate are separate routes, so this remounts between them. Offset the animations by the time
  // already spent so the print keeps drawing where it left off.
  useLayoutEffect(() => {
    const now = performance.now()
    if (now - clock.leftAt > CONTINUE_MS) clock.start = now
    ref.current?.style.setProperty('--elapsed', `${Math.round(now - clock.start)}ms`)
    return () => {
      clock.leftAt = performance.now()
    }
  }, [])

  const stalled = phase === 'stalled'
  const current = stalled ? 1 : STEPS.indexOf(phase)
  return (
    <main className="status-screen lead lead-room" id="main">
      <section
        ref={ref}
        className="idcheck"
        data-phase={phase}
        role={stalled ? 'alert' : 'status'}
        aria-live={stalled ? 'assertive' : 'polite'}
      >
        <div className="idcheck__box" aria-hidden="true">
          <svg className="idcheck__print" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid meet">
            <defs>
              <clipPath id={clipId}>
                <ellipse cx={FINGER.cx} cy={FINGER.cy} rx={FINGER.rx} ry={FINGER.ry} />
              </clipPath>
            </defs>
            <g clipPath={`url(#${clipId})`}>
              {PRINT.ridges.map((r, i) => (
                <path key={i} className="idcheck__ridge" d={r.d} pathLength={1} style={{ '--d': `${r.delay}ms` } as CSSProperties} />
              ))}
            </g>
            {PRINT.marks.map((m) => (
              <g key={`${m.x},${m.y}`} className="idcheck__mark" style={{ '--d': `${m.delay}ms` } as CSSProperties}>
                <circle cx={m.x} cy={m.y} r={5} />
                <line x1={m.x + 4} y1={m.y - 4} x2={m.x + 10} y2={m.y - 10} />
              </g>
            ))}
          </svg>
          <span className="idcheck__scan" />
          <span className="idcheck__ticks" />
          <span className="idcheck__stamp">{t('identity.stamp')}</span>
          <span className="idcheck__ref">
            <span>{t('identity.card')}</span>
            <span>{t('identity.index')}</span>
          </span>
        </div>
        <div className="idcheck__readout">
          <h1 className="idcheck__title">{t(`identity.${phase}.title`)}</h1>
          <p className="idcheck__text">{t(`identity.${phase}.text`)}</p>
          <ol className="idcheck__steps" aria-label={t('identity.progress')}>
            {STEPS.map((step, i) => {
              const state = i < current || (phase === 'enter' && i === current) ? 'done' : i === current && !stalled ? 'active' : 'pending'
              return (
                <li key={step} className={`idcheck__step is-${state}`} aria-current={state === 'active' ? 'step' : undefined}>
                  <i aria-hidden="true" />
                  {t(`identity.steps.${step}`)}
                  {state === 'done' && <span className="sr-only">{t('identity.done')}</span>}
                </li>
              )
            })}
          </ol>
          {children && <div className="idcheck__actions">{children}</div>}
        </div>
      </section>
    </main>
  )
}
