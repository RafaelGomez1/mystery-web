import { useTranslation } from 'react-i18next'
import type { IntroStage } from '../api/client'
import { IconScreen } from '../components/Icons'

/**
 * La escena inicial, seen from a phone: detectives only wait and look at the shared screen. One card, no controls.
 * The status region wraps the words, so the change from "wait" to "look at the board" is announced once.
 */
export function IntroWait({ stage }: { stage: IntroStage }) {
  const { t } = useTranslation()
  const playing = stage.phase === 'STARTED'
  const key = playing ? 'playing' : 'wait'
  return (
    <div className="dwait">
      <div className={`dwait__object${playing ? ' is-live' : ''}`} aria-hidden="true">
        <IconScreen size={56} />
      </div>
      <div role="status">
        <div className="masthead">
          <span className="rule-red" aria-hidden="true" />
          <h1 className="display">{t(`detective.intro.${key}Title`)}</h1>
          {/* The case title is not part of what a detective may read, so the dateline is the scene's own title. */}
          <p className="label dateline">{stage.title}</p>
        </div>
        <p className="text">{t(`detective.intro.${key}Text`)}</p>
        {playing && <p className="text">{t('detective.intro.playingNext')}</p>}
      </div>
    </div>
  )
}
