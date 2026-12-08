import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type CurrentStage } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'

type Job = { key: string; run: (token: string) => Promise<void>; unlocks?: boolean }

/**
 * The live loop of a stage, in order: reveal the hints, reveal the solution, unlock the next stage.
 * One yellow panel always carries the next step; the ladder below shows what the room has already seen.
 * Each action has exactly one button on screen at any time.
 */
export function StageActions({ investigationId, stage, accusing = false }: { investigationId: string; stage: CurrentStage; /** The accusation has started: nothing can be revealed any more, only what the room already saw is kept. */ accusing?: boolean }) {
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
  const isLast = stage.isLastStage
  const canHint = can('investigations:reveal-hint')
  const canSolution = can('investigations:reveal-solution')
  const canUnlock = can('investigations:unlock-next-stage')

  const revealSolution = () => setConfirmSolution(true)
  const revealNextHint = () => {
    if (nextHint) act.mutate({ key: nextHint.id, run: (tk) => api.revealHint(tk, investigationId, stage.id, nextHint.id) })
  }
  const unlock = () => act.mutate({ key: 'unlock', unlocks: true, run: (tk) => api.unlockNextStage(tk, investigationId, stage.id) })

  // The one step the Lead is expected to take next.
  type Next = { title: string; text?: string; label: string; busyLabel: string; busyKey: string; run: () => void; allowed: boolean } | { title: string; text: string; anchor: string; label: string }
  const next: Next = !solutionRevealed && nextHint
    ? {
        title: t('actions.nextHintTitle', { n: nextHint.number }),
        label: t('actions.revealHint', { n: nextHint.number }),
        busyLabel: t('actions.revealing'),
        busyKey: nextHint.id,
        run: revealNextHint,
        allowed: canHint,
      }
    : !solutionRevealed
      ? {
          title: t('actions.nextSolutionTitle'),
          text: t('actions.nextSolutionText'),
          label: t('actions.revealSolution'),
          busyLabel: t('actions.revealing'),
          busyKey: 'solution',
          run: revealSolution,
          allowed: canSolution,
        }
      : isLast
        ? { title: t('actions.nextLastTitle'), text: t('actions.lastStage'), anchor: '#accuse-title', label: t('actions.goToAccuse') }
        : {
            title: t('actions.nextUnlockTitle'),
            label: t('actions.unlock'),
            busyLabel: t('actions.unlocking'),
            busyKey: 'unlock',
            run: unlock,
            allowed: canUnlock,
          }

  // Skipping ahead stays possible, as a quiet secondary step under the ladder: the solution before the last hint,
  // or a leftover hint after the solution. Each action still has exactly one button on screen.
  const solutionIsSecondary = Boolean(nextHint) && !solutionRevealed
  const hintIsSecondary = Boolean(nextHint) && solutionRevealed

  if (accusing) {
    const seen = hints.filter((h) => h.revealed && h.text)
    const solution = solutionRevealed ? stage.solution : undefined
    return (
      <section className="section ladder-wrap" aria-labelledby="revealed-title">
        <details className="revealed">
          <summary className="title" id="revealed-title">
            {t('actions.revealedTitle')}
          </summary>
          {seen.length === 0 && !solution ? (
            <p className="panel__muted">{t('actions.revealedNone')}</p>
          ) : (
            <ol className="ladder">
              {seen.map((h) => (
                <li className="hint" key={h.id}>
                  <span className="label">{t('hints.n', { n: h.number })}</span>
                  <span className="hint__text">{h.text}</span>
                </li>
              ))}
              {solution && (
                <li className="hint hint--solution">
                  <span className="label">{t('actions.solution')}</span>
                  <span className="hint__text">{solution}</span>
                </li>
              )}
            </ol>
          )}
        </details>
      </section>
    )
  }

  return (
    <>
      <section className="section next-wrap" aria-labelledby="next-title">
        <div className="next">
          <h2 className="display" id="next-title">
            {next.title}
          </h2>
          {next.text && <p>{next.text}</p>}
          {'anchor' in next ? (
            <a className="btn btn--ink" href={next.anchor}>
              {next.label}
            </a>
          ) : (
            <button
              type="button"
              className="btn btn--ink"
              disabled={busy || !next.allowed}
              aria-describedby={!next.allowed ? 'actions-reason' : undefined}
              onClick={next.run}
            >
              {pendingKey === next.busyKey ? next.busyLabel : next.label}
            </button>
          )}
          {'anchor' in next ? null : !next.allowed && (
            <p className="reason" id="actions-reason">
              {t('actions.noScope')}
            </p>
          )}
        </div>
      </section>

      <section className="section ladder-wrap" aria-labelledby="actions-title">
        <h2 className="title" id="actions-title">
          {t('actions.title')}
        </h2>
        {hints.length === 0 ? (
          <p className="panel__muted">{t('hints.none')}</p>
        ) : (
          <ol className="ladder">
            {hints.map((h) => (
              <li className={`hint${h.revealed ? '' : ' hint--sealed'}`} key={h.id}>
                <span className="label">{t('hints.n', { n: h.number })}</span>
                <span className="hint__text">
                  {h.revealed ? (
                    h.text
                  ) : (
                    <span className="seal">{t('actions.sealed')}</span>
                  )}
                </span>
              </li>
            ))}
            <li className={`hint hint--solution${solutionRevealed ? '' : ' hint--sealed'}`}>
              <span className="label">{t('actions.solution')}</span>
              <span className="hint__text">
                {solutionRevealed && stage.solution ? stage.solution : <span className="seal">{t('actions.sealed')}</span>}
              </span>
            </li>
          </ol>
        )}
        {hints.length === 0 && solutionRevealed && stage.solution && (
          <p className="hint__text" style={{ marginTop: 'var(--s-3)' }}>
            <span className="label">{t('actions.solution')}</span> {stage.solution}
          </p>
        )}
        {solutionIsSecondary && (
          <div className="ladder-actions">
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy || !canSolution}
              aria-describedby={!canSolution ? 'reason-solution' : undefined}
              onClick={revealSolution}
            >
              {pendingKey === 'solution' ? t('actions.revealing') : t('actions.revealSolution')}
            </button>
            {!canSolution && (
              <p className="reason" id="reason-solution">
                {t('actions.noScope')}
              </p>
            )}
          </div>
        )}
        {hintIsSecondary && nextHint && (
          <div className="ladder-actions">
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy || !canHint}
              aria-describedby={!canHint ? 'reason-hint' : undefined}
              onClick={revealNextHint}
            >
              {pendingKey === nextHint.id ? t('actions.revealing') : t('actions.revealHint', { n: nextHint.number })}
            </button>
            {!canHint && (
              <p className="reason" id="reason-hint">
                {t('actions.noScope')}
              </p>
            )}
          </div>
        )}
        {act.isError && (
          <div className="notice" role="alert" style={{ marginTop: 'var(--s-4)' }}>
            <strong>{t('actions.failed')}</strong>
            <span>{errorMessage(act.error)}</span>
          </div>
        )}
      </section>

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
    </>
  )
}
