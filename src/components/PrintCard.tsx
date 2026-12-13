import { useId, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { buildPrint, FINGER } from './fingerprint'

const PRINT = buildPrint()

/**
 * The sign-in's desk object: a fingerprint record card with the Lead's print inked in (the same whorl the identity
 * check compares). Decorative; the page's heading and button carry the content.
 * - `taking`: the print is being taken while Google opens: the scan loops and the ridge endings are marked.
 */
export function PrintCard({ taking }: { taking: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className={`printcard${taking ? ' is-taking' : ''}`} aria-hidden="true">
      <div className="printcard__under" />
      <div className="printcard__sheet">
        <div className="printcard__head">
          <b>{t('signIn.card.title')}</b>
          <span>{t('signIn.archive')}</span>
        </div>
        <div className="printcard__fields">
          <p>
            <b>{t('signIn.card.name')}</b>
            <span className="printcard__redact" />
          </p>
          <p>
            <b>{t('signIn.card.hand')}</b>
            {t('signIn.card.right')}
          </p>
        </div>
        <div className="printcard__box">
          <span className="printcard__label">{t('print.index')}</span>
          <svg className="printcard__print" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid meet">
            <defs>
              <clipPath id={`${id}clip`}>
                <ellipse cx={FINGER.cx} cy={FINGER.cy} rx={FINGER.rx} ry={FINGER.ry} />
              </clipPath>
              {/* Rolled ink: slightly ragged ridge edges. Static, never animated. */}
              <filter id={`${id}ink`} x="-5%" y="-5%" width="110%" height="110%">
                <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={4} result="n" />
                <feDisplacementMap in="SourceGraphic" in2="n" scale={2.2} />
              </filter>
            </defs>
            <g clipPath={`url(#${id}clip)`} filter={`url(#${id}ink)`}>
              {PRINT.ridges.map((r, i) => (
                <path key={i} className="printcard__ridge" d={r.d} pathLength={1} style={{ '--d': `${r.delay}ms` } as CSSProperties} />
              ))}
            </g>
            {taking &&
              PRINT.marks.map((m) => (
                <g key={`${m.x},${m.y}`} className="printcard__mark" style={{ '--d': `${m.delay}ms` } as CSSProperties}>
                  <circle cx={m.x} cy={m.y} r={6} />
                  <line x1={m.x + 5} y1={m.y - 5} x2={m.x + 12} y2={m.y - 12} />
                </g>
              ))}
          </svg>
          <span className="printcard__scan" />
          <span className="printcard__stamp">{t('signIn.card.stamp')}</span>
        </div>
      </div>
      <svg className="printcard__clip" viewBox="0 0 26 84">
        <defs>
          <linearGradient id={`${id}wire`} x1="0" x2="1">
            <stop offset="0" stopColor="#c9a14a" />
            <stop offset=".45" stopColor="#f0d68a" />
            <stop offset="1" stopColor="#c9a14a" />
          </linearGradient>
        </defs>
        <path
          d="M7 22 V70 A6 6 0 0 0 19 70 V11 A8 8 0 0 0 3 11 V62 A4 4 0 0 0 11 62 V24"
          fill="none"
          stroke={`url(#${id}wire)`}
          strokeWidth={2.6}
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
