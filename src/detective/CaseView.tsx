import { useTranslation } from 'react-i18next'
import type { InvestigationState } from '../api/client'
import { EvidenceGallery } from '../components/EvidenceGallery'

/**
 * The Case section: what the group is working on now. Revealed hints only, and never a total: a
 * detective cannot know how many exist. No solution and no board.
 */
export function CaseView({ investigationId, state, failed, onRetry }: { investigationId: string; state?: InvestigationState; failed: boolean; onRetry: () => void }) {
  const { t } = useTranslation()
  const stage = state?.currentStage
  const challenge = stage?.challenge
  const text = challenge && 'text' in challenge ? (challenge.text as string) : undefined
  const hints = (stage?.hints ?? []).filter((h) => h.revealed)

  if (!stage) {
    return (
      <section className="notebook page" aria-labelledby="case-title">
        <h2 className="page__title" id="case-title">
          {t('detective.case.title')}
        </h2>
        {failed ? (
          <div className="notice" role="alert">
            <span>{t('desk.stageError')}</span>
            <button type="button" className="btn btn--secondary" onClick={onRetry}>
              {t('common.retry')}
            </button>
          </div>
        ) : (
          <p className="page__text">{t('desk.stageLoading')}</p>
        )}
      </section>
    )
  }

  return (
    <>
      <section className="notebook page" aria-labelledby="case-title">
        <h2 className="page__title" id="case-title">
          {stage.title}
        </h2>
        <p className="page__text">{text ?? t('stage.finalPrompt')}</p>

        <h3 className="page__sub">{t('hints.title')}</h3>
        {hints.length === 0 ? (
          <p className="page__muted">{t('hints.noneRevealed')}</p>
        ) : (
          <ol className="dhints">
            {hints.map((h) => (
              <li className="dhint" key={h.id}>
                <span className="dhint__n">{t('hints.n', { n: h.number })}</span>
                <span className="dhint__text">{h.text}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="page__num">{t('desk.stage', { number: stage.number, total: stage.totalStages })}</p>
      </section>
      <div className="desk-block">
        <EvidenceGallery investigationId={investigationId} currentStage={stage.number} />
      </div>
    </>
  )
}
