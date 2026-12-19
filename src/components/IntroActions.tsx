import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IntroStage } from '../api/client'
import { useFinishIntro, useStartIntro } from '../api/hooks'
import { useScopes } from '../auth/useScopes'
import { ConfirmDialog } from './ConfirmDialog'

/**
 * The Lead's step while the case is on its opening scene: one yellow card. Before the film, "Empezar la investigación"
 * (no readiness info, no skip: the Inspector judges when the room is ready); while it plays, "Saltar la escena inicial"
 * behind a confirmation. No hints, solution, unlock or accusation exist on this stage.
 */
export function IntroActions({ investigationId, stage }: { investigationId: string; stage: IntroStage }) {
  const { t } = useTranslation()
  const { can } = useScopes()
  const start = useStartIntro(investigationId)
  const finish = useFinishIntro(investigationId, 'LEAD')
  const [confirmSkip, setConfirmSkip] = useState(false)

  const playing = stage.phase === 'STARTED'
  const canStart = can('investigations:start-intro')
  const busy = start.isPending || finish.isPending
  const failed = playing ? finish.isError : start.isError
  const reason = !playing && !canStart ? t('intro.lead.noScope') : failed ? t('intro.failed') : undefined

  return (
    <section className="section next-wrap" aria-labelledby="next-title">
      <div className="next">
        <h2 className="display" id="next-title">
          {t(playing ? 'intro.lead.playingTitle' : 'intro.lead.waitTitle')}
        </h2>
        <p>{t(playing ? 'intro.lead.playingText' : 'intro.lead.waitCard')}</p>
        <button
          type="button"
          className="btn btn--ink"
          disabled={busy || (!playing && !canStart)}
          aria-describedby={reason ? 'actions-reason' : undefined}
          onClick={() => (playing ? setConfirmSkip(true) : start.mutate())}
        >
          {playing ? t('intro.skip') : start.isPending ? t('intro.lead.starting') : t('intro.lead.start')}
        </button>
        {reason && (
          <p className="reason" id="actions-reason" role={failed ? 'alert' : undefined}>
            {reason}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={confirmSkip}
        title={t('intro.skipTitle')}
        confirmLabel={t('intro.skipConfirm')}
        onCancel={() => setConfirmSkip(false)}
        onConfirm={() => {
          setConfirmSkip(false)
          finish.mutate()
        }}
      >
        <p>{t('intro.skipText')}</p>
      </ConfirmDialog>
    </section>
  )
}
