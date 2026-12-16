import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { nameList, paragraphs, readMs, TYPE_PER_SECOND, type FinaleKind } from '../accusation/finaleModel'
import { CulpritPrint } from '../components/CulpritPrint'
import { Tack } from '../components/Polaroid'
import { reducedMotion } from './choreography'
import { sleep } from './motion'
import { sound } from './sound'

type Props = {
  kind: FinaleKind
  culprit?: { name: string; imageUrl?: string }
  /** Names of the characters accused wrongly, in order. */
  accused: readonly string[]
  walkthrough?: string
  /** The culprit read is still on its way. */
  loading: boolean
  /** The culprit read failed: the report says so and offers a retry. */
  failed: boolean
  onRetry: () => void
  /** The finale is bringing the print in: it and the report are not there yet. */
  arriving: boolean
  /** Seen live: the report types itself out. After a refresh it is simply there. */
  live: boolean
}

/** The end of the accusation board: the culprit's print pinned on the left, the "Así fue" report on the right. */
export function FinaleBoard({ kind, culprit, accused, walkthrough, loading, failed, onRetry, arriving, live }: Props) {
  const { t } = useTranslation()
  const walk = paragraphs(walkthrough)
  const report = failed || loading || walk.length > 0
  const line = kind === 'solved' ? t(`finale.solvedOn_${Math.min(3, accused.length + 1)}`) : undefined
  const tried = accused.length === 0 ? '' : kind === 'solved' ? t('finale.before', { names: accused.join(' · ') }) : t('finale.accused', { names: nameList(accused) })

  return (
    <div className={`fboard${report ? '' : ' is-solo'}${arriving ? ' is-arriving' : kind === 'solved' && live ? ' is-stamping' : ''}`}>
      <div className="fboard__who">
        <CulpritPrint kind={kind} name={culprit?.name} imageUrl={culprit?.imageUrl} />
        {line && <p className="fboard__line">{line}</p>}
        {tried && <p className="fboard__tried">{tried}</p>}
      </div>
      {report && (
        <article className="report" aria-labelledby="report-title">
          <Tack />
          <header className="report__head">
            <h2 className="report__title" id="report-title">
              {t('finale.how')}
            </h2>
          </header>
          {failed ? (
            <p className="report__note" role="alert">
              {t('finale.failed')}
              <button type="button" className="btn btn--secondary" onClick={onRetry}>
                {t('finale.retry')}
              </button>
            </p>
          ) : loading ? (
            <p className="report__note" role="status">
              {t('finale.loading')}
            </p>
          ) : arriving ? (
            // The report starts telling once the print has landed beside it.
            <div className="report__body" />
          ) : (
            <ReportBody walk={walk} live={live} />
          )}
        </article>
      )}
    </div>
  )
}

/**
 * The walkthrough, read to the room: one paragraph at a time, typed out and then held until it could be read aloud,
 * the newest always in view; then the whole text stays. Screen readers get the whole text at once.
 */
function ReportBody({ walk, live }: { walk: string[]; live: boolean }) {
  // Paragraphs fully shown, and the characters typed of the next one.
  const [shown, setShown] = useState(live ? 0 : walk.length)
  const [typed, setTyped] = useState(0)
  // Without motion the paragraphs fade in one by one instead of being typed.
  const [fade] = useState(() => live && reducedMotion())
  const body = useRef<HTMLDivElement>(null)
  const typing = shown < walk.length

  const tell = useEffectEvent(async (signal: AbortSignal) => {
    if (!live) return
    const reduced = reducedMotion()
    for (let i = 0; i < walk.length; i++) {
      const text = walk[i]
      const started = Date.now()
      if (!reduced) {
        for (let n = 1; n <= text.length && !signal.aborted; n++) {
          setTyped(n)
          if (n % 3 === 0) sound.play('key')
          await sleep(1000 / TYPE_PER_SECOND, signal)
        }
      }
      if (signal.aborted) return
      setShown(i + 1)
      setTyped(0)
      if (i < walk.length - 1) await sleep(Math.max(900, readMs(text) - (Date.now() - started)), signal)
    }
  })

  // One telling per mount; `shown` only moves forward from inside it.
  useEffect(() => {
    const job = new AbortController()
    const timer = setTimeout(() => void tell(job.signal))
    return () => {
      clearTimeout(timer)
      job.abort()
    }
  }, [])

  // The newest line stays in view as it is typed (every few words, not every key).
  const step = Math.floor(typed / 40)
  useEffect(() => {
    const last = body.current?.lastElementChild
    if (last && typeof last.scrollIntoView === 'function') last.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [shown, step])

  const size = walk.join(' ').length > 900 ? 'sm' : 'md'
  return (
    <>
      <div ref={body} className="report__body" data-size={size} tabIndex={0} aria-hidden={typing ? 'true' : undefined}>
        {walk.slice(0, shown).map((p, i) => (
          <p key={i} className={fade ? 'is-fading' : undefined}>
            {p}
          </p>
        ))}
        {typing && typed > 0 && <p className="is-typing">{walk[shown].slice(0, typed)}</p>}
      </div>
      {typing && (
        <div className="sr-only">
          {walk.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
    </>
  )
}
