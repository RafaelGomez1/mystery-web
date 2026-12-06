import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type CurrentStage } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'
import { IconBadge } from './Icons'

type Job = { key: string; run: (token: string) => Promise<void>; unlocks?: boolean }

export function StageActions({ investigationId, stage }: { investigationId: string; stage: CurrentStage }) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [confirmSolution, setConfirmSolution] = useState(false)

  const act = useMutation({
    mutationFn: async (job: Job) => job.run((await getTokens()).accessToken),
    // Refresh either way: a stale click (STAGE_NOT_CURRENT, HINT_OUT_OF_ORDER) is fixed by re-reading.
    onSettled: (_d, _e, job) => {
      void queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] })
      if (job.unlocks) void queryClient.invalidateQueries({ queryKey: ['evidences', investigationId] })
    },
  })
  const busy = act.isPending
  const pendingKey = act.isPending ? act.variables.key : undefined

  const hints = stage.hints ?? []
  const nextHint = hints.find((h) => !h.revealed)
  const solutionRevealed = stage.solutionRevealed ?? false
  const isLast = stage.number >= stage.totalStages
  const noScope = t('actions.noScope')

  return (
    <section className="actions" aria-labelledby="actions-title">
      <h3 className="section-title" id="actions-title">
        {t('actions.title')}
      </h3>

      {hints.length > 0 && (
        <ol className="hint-rows">
          {hints.map((h) => {
            const isNext = nextHint?.id === h.id
            const needsScope = !can('investigations:reveal-hint')
            const reason = h.revealed
              ? undefined
              : needsScope
                ? noScope
                : isNext
                  ? undefined
                  : t('actions.hintOrder', { n: h.number - 1 })
            return (
              <li className={`hint-row${h.revealed ? ' is-revealed' : ''}`} key={h.id}>
                <div className="hint-row__head">
                  <span className="hint-row__n">{t('hints.n', { n: h.number })}</span>
                  {h.revealed && (
                    <span className="chip">
                      <IconBadge size={16} />
                      {t('actions.revealed')}
                    </span>
                  )}
                </div>
                <p className="hint-row__text">{h.text}</p>
                {!h.revealed && (
                  <>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      disabled={busy || !isNext || needsScope}
                      aria-describedby={reason ? `reason-${h.id}` : undefined}
                      onClick={() => act.mutate({ key: h.id, run: (tk) => api.revealHint(tk, investigationId, stage.id, h.id) })}
                    >
                      {pendingKey === h.id ? t('actions.revealing') : t('actions.revealHint', { n: h.number })}
                    </button>
                    {reason && (
                      <p className="reason" id={`reason-${h.id}`}>
                        {reason}
                      </p>
                    )}
                  </>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {hints.length === 0 && <p className="panel__muted">{t('hints.none')}</p>}

      <div className="solution">
        {solutionRevealed && stage.solution && (
          <div className="solution__note">
            <span className="hint-note__n">{t('actions.solution')}</span>
            {stage.solution}
          </div>
        )}
        <button
          type="button"
          className="btn btn--secondary"
          disabled={busy || solutionRevealed || !can('investigations:reveal-solution')}
          aria-describedby={!can('investigations:reveal-solution') ? 'reason-solution' : undefined}
          onClick={() => setConfirmSolution(true)}
        >
          {pendingKey === 'solution' ? t('actions.revealing') : solutionRevealed ? t('actions.solutionRevealed') : t('actions.revealSolution')}
        </button>
        {!can('investigations:reveal-solution') && (
          <p className="reason" id="reason-solution">
            {noScope}
          </p>
        )}
      </div>

      <div className="unlock">
        <button
          type="button"
          className="btn btn--primary"
          disabled={busy || !solutionRevealed || isLast || !can('investigations:unlock-next-stage')}
          aria-describedby="reason-unlock"
          onClick={() => act.mutate({ key: 'unlock', unlocks: true, run: (tk) => api.unlockNextStage(tk, investigationId, stage.id) })}
        >
          {pendingKey === 'unlock' ? t('actions.unlocking') : t('actions.unlock')}
        </button>
        <p className="reason" id="reason-unlock">
          {isLast
            ? t('actions.lastStage')
            : !can('investigations:unlock-next-stage')
              ? noScope
              : !solutionRevealed
                ? t('actions.unlockNeedsSolution')
                : t('actions.unlockHint')}
        </p>
      </div>

      {act.isError && (
        <div className="notice" role="alert">
          <strong>{t('actions.failed')}</strong>
          <span>{errorMessage(act.error)}</span>
        </div>
      )}

      <ConfirmDialog
        open={confirmSolution}
        title={t('actions.confirmSolutionTitle')}
        confirmLabel={t('actions.revealSolution')}
        onCancel={() => setConfirmSolution(false)}
        onConfirm={() => {
          setConfirmSolution(false)
          act.mutate({ key: 'solution', run: (tk) => api.revealSolution(tk, investigationId, stage.id) })
        }}
      >
        <p>{t('actions.confirmSolutionText')}</p>
      </ConfirmDialog>
    </section>
  )
}
