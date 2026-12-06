import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { CurrentStage } from '../api/client'
import type { StreamState } from '../live/useInvestigationStream'
import { ConnectionLamp } from './ConnectionLamp'

type Props = {
  caseTitle?: string
  stage?: CurrentStage
  loadingText: string
  stream: StreamState
}

/** The current stage question, always on screen. The final stage has no text: it asks who did it. */
export function StageBar({ caseTitle, stage, loadingText, stream }: Props) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const challenge = stage?.challenge
  const text = challenge && 'text' in challenge ? (challenge.text as string) : undefined
  const prompt = stage ? (text ?? t('stage.finalPrompt')) : undefined
  const long = (prompt?.length ?? 0) > 90

  return (
    <section className="stage-bar" aria-label={t('desk.title')}>
      <Link className="stage-bar__back" to="/lead">
        {t('desk.backToCases')}
      </Link>
      <h1 className="stage-bar__case">{caseTitle ?? t('desk.title')}</h1>
      <p className="stage-bar__count">
        {stage ? t('desk.stage', { number: stage.number, total: stage.totalStages }) : loadingText}
      </p>
      {stage && <p className="stage-bar__title">{stage.title}</p>}
      <ConnectionLamp state={stream} />
      {prompt && (
        <div className="stage-bar__challenge">
          <p className={`stage-bar__prompt${long && !expanded ? ' is-clamped' : ''}`} id="stage-prompt">
            {prompt}
          </p>
          {long && (
            <button
              type="button"
              className="stage-bar__more"
              aria-expanded={expanded}
              aria-controls="stage-prompt"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? t('stage.less') : t('stage.more')}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
