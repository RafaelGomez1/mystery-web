import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PrintBox, type PrintMode } from './PrintBox'

/**
 * - `print`: Auth0 is finishing the sign-in (callback, session restore): the print is taken.
 * - `match`: the API is registering the user: the print is compared against the archive.
 * - `enter`: identified; the desk is opening (a short beat before the case list).
 * - `stalled`: the wait ran past the limit; the print freezes and the actions offer a way out.
 */
export type IdentityPhase = 'print' | 'match' | 'enter' | 'stalled'

type Props = { phase: IdentityPhase; children?: ReactNode }

const STEPS = ['print', 'match', 'enter'] as const
const MODE: Record<IdentityPhase, PrintMode> = { print: 'draw', match: 'match', enter: 'identified', stalled: 'frozen' }

/**
 * The sign-in handoff, from the callback to the case list: one fingerprint check that follows the real states.
 * The print and its marks are decorative; the title, text and steps carry the state for assistive tech.
 */
export function IdentityCheck({ phase, children }: Props) {
  const { t } = useTranslation()
  const stalled = phase === 'stalled'
  const current = stalled ? 1 : STEPS.indexOf(phase)
  return (
    <main className="status-screen lead lead-room" id="main">
      <section
        className="idcheck"
        data-phase={phase}
        role={stalled ? 'alert' : 'status'}
        aria-live={stalled ? 'assertive' : 'polite'}
      >
        <PrintBox mode={MODE[phase]} />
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
