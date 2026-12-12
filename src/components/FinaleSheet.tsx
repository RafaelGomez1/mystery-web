import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { nameList, paragraphs, type FinaleKind } from '../accusation/finaleModel'
import { vibrate } from '../accusation/vibrate'
import { CulpritPrint } from './CulpritPrint'
import '../styles/finale.css'

type Props = {
  /** `closed` when this seat cannot tell how it ended (a detective after a refresh). */
  kind: FinaleKind | 'closed'
  culprit?: { name: string; imageUrl?: string }
  /** Names of the characters accused wrongly, in order, where this seat knows them. */
  accused: readonly string[]
  walkthrough?: string
  loading: boolean
  failed: boolean
  onRetry: () => void
  /** Opened by the live event: a short version of the wall's moment and one buzz. Reopened later: just the sheet. */
  live: boolean
  onClose: () => void
}

/**
 * The end of the case in the hand, for the Lead and the detectives: the culprit's print stamped "Culpable", how the
 * room got there, and "Así fue" to read at their own pace. Full screen on a phone, a sheet over the desk from tablet up.
 */
export function FinaleSheet({ kind, culprit, accused, walkthrough, loading, failed, onRetry, live, onClose }: Props) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const walk = paragraphs(walkthrough)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    if (live && kind !== 'closed') vibrate(kind === 'solved' ? 'solved' : 'wrong')
  }, [live, kind])

  const title = t(kind === 'exhausted' ? 'accusation.unsolved' : 'accusation.solved')
  const line = kind === 'solved' ? t(`finale.solvedOn_${Math.min(3, accused.length + 1)}`) : kind === 'exhausted' ? t('finale.exhausted') : undefined
  const tried = accused.length === 0 ? '' : kind === 'solved' ? t('finale.before', { names: accused.join(' · ') }) : t('finale.accused', { names: nameList(accused) })

  return (
    <dialog ref={ref} className={`fsheet fsheet--${kind}${live ? ' is-live' : ''}`} aria-label={title} onClose={onClose} onCancel={onClose}>
      {/* Scrolls on a short phone: focusable so the keyboard can read the whole story (it holds no controls above the fold). */}
      <div className="fsheet__scroll" tabIndex={0}>
        <div className="fsheet__hero">
          <CulpritPrint kind={kind} name={culprit?.name} imageUrl={culprit?.imageUrl} />
          {culprit && <p className="sr-only">{t('finale.who', { name: culprit.name })}</p>}
          {line && <p className="fsheet__line">{line}</p>}
          {tried && <p className="fsheet__tried">{tried}</p>}
        </div>
        <section className="fsheet__walk" aria-labelledby="fsheet-how">
          <h2 id="fsheet-how">{t('finale.how')}</h2>
          <span className="rule-red" aria-hidden="true" />
          {failed ? (
            <div className="fsheet__note" role="alert">
              <p>{t('finale.failed')}</p>
              <button type="button" className="btn btn--secondary" onClick={onRetry}>
                {t('finale.retry')}
              </button>
            </div>
          ) : loading ? (
            <p role="status">{t('finale.loading')}</p>
          ) : (
            walk.map((p, i) => <p key={i}>{p}</p>)
          )}
        </section>
      </div>
      <div className="fsheet__foot">
        <button type="button" className="btn btn--primary" onClick={onClose}>
          {t('finale.close')}
        </button>
      </div>
    </dialog>
  )
}
