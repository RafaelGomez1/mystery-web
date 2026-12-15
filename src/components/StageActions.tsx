import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type CurrentStage } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'

type Job = { key: string; run: (token: string) => Promise<void>; unlocks?: boolean }
type Hint = NonNullable<CurrentStage['hints']>[number]

/**
 * The live loop of a stage. One yellow card carries the stage-level step (unlock the next stage, or open the
 * accusation on the last one); every hint and the solution is a case-file card that reveals itself, in order. The last
 * stage has no solution card: the accusation takes its place. On a phone the yellow card closes the page, under the hints.
 * Each action has exactly one button on screen. Unrevealed text never reaches the DOM.
 */
export function StageActions({ investigationId, stage, accusing = false }: { investigationId: string; stage: CurrentStage; /** The accusation has started: nothing can be revealed any more, only what the room already saw is kept. */ accusing?: boolean }) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [confirmSolution, setConfirmSolution] = useState(false)
  const [expanded, setExpanded] = useState(false)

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
  const canStart = can('investigations:start-accusation')

  const revealHint = (hint: Hint) => act.mutate({ key: hint.id, run: (tk) => api.revealHint(tk, investigationId, stage.id, hint.id) })
  const unlock = () => act.mutate({ key: 'unlock', unlocks: true, run: (tk) => api.unlockNextStage(tk, investigationId, stage.id) })
  const start = () => act.mutate({ key: 'start', run: (tk) => api.startAccusation(tk, investigationId) })

  if (accusing) {
    const seen = hints.filter((h) => h.revealed && h.text)
    const solution = solutionRevealed ? stage.solution : undefined
    if (seen.length === 0 && !solution) return null
    return (
      <section className={`revealed${expanded ? ' is-open' : ''}`} aria-labelledby="revealed-title">
        <h2 className="label" id="revealed-title">
          {t('actions.revealedTitle')}
        </h2>
        <ol className="revealed__list" id="revealed-list">
          {seen.map((h) => (
            <li key={h.id}>
              <span className="revealed__n">{t('hints.n', { n: h.number })}</span> {h.text}
            </li>
          ))}
          {solution && (
            <li>
              <span className="revealed__n">{t('actions.solution')}</span> {solution}
            </li>
          )}
        </ol>
        <button type="button" className="btn btn--secondary" aria-expanded={expanded} aria-controls="revealed-list" onClick={() => setExpanded((v) => !v)}>
          {expanded ? t('actions.showLess') : t('actions.showAll')}
        </button>
      </section>
    )
  }

  // The stage-level step. Unlocking needs the solution first (the API answers SOLUTION_NOT_REVEALED otherwise),
  // so while the stage is live the button is there but disabled, with the reason next to it.
  const card = isLast
    ? { title: t('actions.lastTitle'), text: t('accuse.startText'), label: t('accuse.start'), busyLabel: t('accuse.starting'), key: 'start', run: start, allowed: canStart, reason: canStart ? undefined : t('accuse.startNoScope') }
    : solutionRevealed
      ? { title: t('actions.nextUnlockTitle'), text: t('actions.solvedText', { n: stage.number + 1 }), label: t('actions.unlock'), busyLabel: t('actions.unlocking'), key: 'unlock', run: unlock, allowed: canUnlock, reason: canUnlock ? undefined : t('actions.noScope') }
      : { title: t('actions.liveTitle'), text: t('actions.liveText'), label: t('actions.unlock'), busyLabel: t('actions.unlocking'), key: 'unlock', run: unlock, allowed: false, reason: t('actions.unlockNeedsSolution') }

  const revealedCount = hints.filter((h) => h.revealed).length
  const reasonFor = (allowed: boolean, id: string) => (allowed ? null : <p className="reason" id={id}>{t('actions.noScope')}</p>)

  return (
    <>
      <section className="section files-wrap" aria-labelledby="actions-title">
        <div className="files-head">
          <h2 className="title" id="actions-title">
            {t('actions.title')}
          </h2>
          <p className="label">
            {isLast
              ? t(hints.length ? 'actions.summaryLast' : 'actions.summaryLastNoHints', { revealed: revealedCount, total: hints.length })
              : t(hints.length ? 'actions.summary' : 'actions.summaryNoHints', { revealed: revealedCount, total: hints.length, solution: t(solutionRevealed ? 'actions.summaryOpen' : 'actions.summarySealed') })}
          </p>
        </div>
        <ol className="files">
          {hints.map((h) => {
            const isNext = h.id === nextHint?.id
            return (
              <li className={`file${h.revealed ? ' is-open' : ''}`} key={h.id}>
                <h3 className="file__tab">
                  {t('hints.n', { n: h.number })}
                  <span className="file__state"> · {t(h.revealed ? 'actions.stateOpen' : 'actions.stateSealed')}</span>
                </h3>
                <div className="file__body">
                  {h.revealed ? (
                    <p className="file__text">{h.text}</p>
                  ) : (
                    <>
                      <span className="file__stamp" aria-hidden="true">
                        {t('actions.stampSealed')}
                      </span>
                      <span className="bars" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    </>
                  )}
                  <div className="file__foot">
                    {h.revealed ? (
                      <p className="label">{t('actions.onScreen')}</p>
                    ) : isNext ? (
                      <>
                        <button
                          type="button"
                          className="btn btn--secondary"
                          disabled={busy || !canHint}
                          aria-describedby={!canHint ? `reason-${h.id}` : undefined}
                          onClick={() => revealHint(h)}
                        >
                          {pendingKey === h.id ? t('actions.revealing') : t('actions.revealHint', { n: h.number })}
                        </button>
                        {reasonFor(canHint, `reason-${h.id}`)}
                      </>
                    ) : (
                      <p className="label">{t('actions.afterHint', { n: h.number - 1 })}</p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
          {!isLast && (
            <li className={`file file--solution${solutionRevealed ? ' is-open' : ''}`}>
              <h3 className="file__tab">
                {t('actions.solution')}
                <span className="file__state"> · {t(solutionRevealed ? 'actions.stateOpen' : 'actions.stateSealed')}</span>
              </h3>
              <div className="file__body">
                {solutionRevealed ? (
                  <>
                    <p className="label">{t('actions.answer')}</p>
                    <p className="file__answer">{stage.solution}</p>
                  </>
                ) : (
                  <>
                    <span className="file__flap" aria-hidden="true" />
                    <span className="file__stamp" aria-hidden="true">
                      {t('actions.stampSecret')}
                    </span>
                    <span className="bars bars--short" aria-hidden="true">
                      <i />
                      <i />
                    </span>
                  </>
                )}
                <div className="file__foot">
                  {solutionRevealed ? (
                    <p className="label">{t('actions.onScreen')}</p>
                  ) : (
                    <>
                      <p className="label">{t('actions.solutionWhen')}</p>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        disabled={busy || !canSolution}
                        aria-describedby={!canSolution ? 'reason-solution' : undefined}
                        onClick={() => setConfirmSolution(true)}
                      >
                        {pendingKey === 'solution' ? t('actions.revealing') : t('actions.revealSolution')}
                      </button>
                      {reasonFor(canSolution, 'reason-solution')}
                    </>
                  )}
                </div>
              </div>
            </li>
          )}
        </ol>
        {act.isError && (
          <div className="notice" role="alert">
            <strong>{t(act.variables?.key === 'start' ? 'accuse.startFailed' : 'actions.failed')}</strong>
            <span>{errorMessage(act.error)}</span>
          </div>
        )}
      </section>

      <section className="section next-wrap" aria-labelledby="next-title">
        <div className="next">
          <h2 className="display" id="next-title">
            {card.title}
          </h2>
          <p>{card.text}</p>
          <button
            type="button"
            className="btn btn--ink"
            disabled={busy || !card.allowed}
            aria-describedby={card.reason ? 'actions-reason' : undefined}
            onClick={card.run}
          >
            {pendingKey === card.key ? card.busyLabel : card.label}
          </button>
          {card.reason && (
            <p className="reason" id="actions-reason">
              {card.reason}
            </p>
          )}
        </div>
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
