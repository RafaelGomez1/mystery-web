import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { CurrentStage } from '../api/client'
import { ConnectionLamp } from '../components/ConnectionLamp'
import { IconPeople } from '../components/Icons'
import type { StreamState } from '../live/useInvestigationStream'
import { promptSize } from './displayModel'
import { SoundControl } from './SoundControl'

type Props = {
  stage?: CurrentStage
  stageFailed: boolean
  stream: StreamState
  /** Lead plus detectives; the Display seat is not counted. Undefined until the list is read. */
  detectives?: number
  /** Replaces the stage question once the investigation has ended. */
  closing?: { text: string }
  /** The view switcher: it lives in the band so the board keeps the height. */
  nav?: ReactNode
}

/** The stage question: one slim strip across the top of the desk, always on screen. */
export function StageBand({ stage, stageFailed, stream, detectives, closing, nav }: Props) {
  const { t } = useTranslation()
  const challenge = stage?.challenge
  const text = challenge && 'text' in challenge ? (challenge.text as string) : undefined
  const prompt = stage ? (text ?? t('stage.finalPrompt')) : undefined
  const hints = stage?.hints ?? []
  const revealed = hints.filter((h) => h.revealed).length

  return (
    <header className="band">
      <div className="band__main">
        {closing ? (
          <>
            <p className="band__prompt band__prompt--closing" role="status">
              {closing.text}
            </p>
          </>
        ) : (
          <>
            <div className="band__head">
              <p className="band__chip band__chip--stage">
                {stage
                  ? t('display.band.stage', { number: stage.number, total: stage.totalStages })
                  : stageFailed
                    ? t('display.band.error')
                    : t('display.band.loading')}
              </p>
              {stage && <h1 className="band__title">{stage.title}</h1>}
              {stage && hints.length > 0 && (
                <p className="band__chip" aria-live="polite">
                  {t('display.band.hints', { revealed, total: hints.length })}
                </p>
              )}
            </div>
            {prompt && (
              <p className="band__prompt" data-size={promptSize(prompt)} aria-live="polite">
                {prompt}
              </p>
            )}
          </>
        )}
      </div>
      <div className="band__status">
        <ConnectionLamp state={stream} />
        {detectives !== undefined && (
          <p className="band__badge" aria-label={t('display.band.detectivesLabel')}>
            <IconPeople size={22} />
            <span>{t('display.band.detectives', { count: detectives })}</span>
          </p>
        )}
        <SoundControl />
        {nav}
      </div>
    </header>
  )
}
