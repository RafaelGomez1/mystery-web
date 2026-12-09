import { useTranslation } from 'react-i18next'
import type { InvestigationState } from '../api/client'
import { EvidenceGallery } from '../components/EvidenceGallery'
import { StageMasthead } from '../components/StageMasthead'
import { HintCards } from './HintCards'

/**
 * The Evidencias section, where a detective lands: the stage (title, question, the hints revealed so far) and the
 * documents. No solution and no board, and never a total of hints.
 */
export function EvidenceView({
  investigationId,
  state,
  failed,
  onRetry,
  freshHint,
}: {
  investigationId: string
  state?: InvestigationState
  failed: boolean
  onRetry: () => void
  /** The number of the hint that has just been revealed, if any. */
  freshHint?: number
}) {
  const { t } = useTranslation()
  const stage = state?.currentStage
  const challenge = stage?.challenge
  const text = challenge && 'text' in challenge ? (challenge.text as string) : undefined

  if (!stage) {
    return failed ? (
      <div className="notice" role="alert">
        <span>{t('desk.stageError')}</span>
        <button type="button" className="btn btn--secondary" onClick={onRetry}>
          {t('common.retry')}
        </button>
      </div>
    ) : (
      <p className="panel__muted">{t('desk.stageLoading')}</p>
    )
  }

  return (
    <>
      <StageMasthead label={t('desk.title')} title={stage.title} dateline={t('desk.stage', { number: stage.number, total: stage.totalStages })} prompt={text ?? t('stage.finalPrompt')} />
      <HintCards hints={stage.hints ?? []} freshNumber={freshHint} />
      <section className="section" aria-labelledby="evidence-title">
        <span className="rule-red" aria-hidden="true" />
        <h2 className="display" id="evidence-title">
          {t('detective.tabs.evidence')}
        </h2>
        <EvidenceGallery investigationId={investigationId} role="DETECTIVE" currentStage={stage.number} variant="files" />
      </section>
    </>
  )
}
