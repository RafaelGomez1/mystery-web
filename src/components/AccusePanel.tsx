import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AccusationGrid } from '../accusation/AccusationGrid'
import { AttemptPips } from '../accusation/AttemptPips'
import { api } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'

type Props = {
  investigationId: string
  caseId: string
  /** The Lead has opened the accusation (`accusationStartedAt` is set). */
  started: boolean
  attemptsLeft: number
  /** Characters already ruled out. */
  accused: readonly string[]
  /** The one ruled out a moment ago: its stamp animates. */
  freshId?: string
}

/**
 * The end of the case. First the Lead decides when the room is ready and opens the accusation (the Display
 * then shows the suspects); after that the same portraits are the input: pick one, confirm, accuse.
 */
export function AccusePanel({ investigationId, caseId, started, attemptsLeft, accused, freshId }: Props) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [chosen, setChosen] = useState('')
  // Sent and not yet in the state: the 204 does not say who was right, so these are locked but not stamped.
  const [submitted, setSubmitted] = useState<string[]>([])
  // A character ruled out (or sent) after it was picked cannot stay picked.
  const picked = accused.includes(chosen) || submitted.includes(chosen) ? '' : chosen
  const [confirming, setConfirming] = useState(false)

  const characters = useQuery({
    queryKey: ['characters', caseId, investigationId],
    enabled: started,
    queryFn: () => api.searchCharacters('LEAD', caseId, investigationId),
  })
  const name = characters.data?.find((c) => c.id === picked)?.name ?? ''
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] })

  const start = useMutation({
    mutationFn: async () => api.startAccusation((await getTokens()).accessToken, investigationId),
    onSettled: refresh,
  })
  const accuse = useMutation({
    mutationFn: async (characterId: string) => api.solve((await getTokens()).accessToken, investigationId, characterId),
    // The 204 does not say who was right: the verdict arrives as an event and the state is read again.
    onSuccess: (_, characterId) => {
      setChosen('')
      setSubmitted((ids) => (ids.includes(characterId) ? ids : [...ids, characterId]))
    },
    onSettled: refresh,
  })

  const canStart = can('investigations:start-accusation')
  const canAccuse = can('investigations:solve')
  const last = characters.data?.find((c) => c.id === freshId)

  if (!started) {
    return (
      <section className="accuse" aria-labelledby="accuse-title">
        <h3 className="section-title" id="accuse-title">
          {t('accuse.title')}
        </h3>
        <p className="panel__muted">{t('accuse.startText')}</p>
        <button
          type="button"
          className="btn btn--primary"
          disabled={start.isPending || !canStart}
          aria-describedby={!canStart ? 'start-reason' : undefined}
          onClick={() => start.mutate()}
        >
          {start.isPending ? t('accuse.starting') : t('accuse.start')}
        </button>
        {!canStart && (
          <p className="reason" id="start-reason">
            {t('accuse.startNoScope')}
          </p>
        )}
        {start.isError && (
          <div className="notice" role="alert">
            <strong>{t('accuse.startFailed')}</strong>
            <span>{errorMessage(start.error)}</span>
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="accuse" aria-labelledby="accuse-title">
      <h3 className="section-title" id="accuse-title">
        {t('accuse.title')}
      </h3>
      <p className="panel__muted">{t('accuse.intro')}</p>
      <AttemptPips left={attemptsLeft} />
      <div className="sr-only" role="status" aria-live="polite">
        {last ? t('accusation.announceWrong', { name: last.name }) : ''}
      </div>

      {characters.isError ? (
        <div className="notice" role="alert">
          <span>{errorMessage(characters.error)}</span>
          <button type="button" className="btn btn--secondary" onClick={() => void characters.refetch()}>
            {t('common.retry')}
          </button>
        </div>
      ) : (
        <AccusationGrid
          scale="lead"
          characters={characters.data ?? []}
          status={characters.isSuccess ? 'ready' : 'loading'}
          accused={accused}
          freshId={freshId}
          picked={picked}
          onPick={setChosen}
          locked={submitted}
          disabled={accuse.isPending}
        />
      )}

      <button
        type="button"
        className="btn btn--primary"
        disabled={!picked || accuse.isPending || !canAccuse}
        onClick={() => setConfirming(true)}
      >
        {accuse.isPending ? t('accuse.sending') : picked ? t('accuse.send', { name }) : t('accuse.pick')}
      </button>
      {!canAccuse && <p className="reason">{t('accuse.noScope')}</p>}
      {accuse.isError && (
        <div className="notice" role="alert">
          <strong>{t('accuse.failed')}</strong>
          <span>{errorMessage(accuse.error)}</span>
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        title={t('accuse.confirmTitle', { name })}
        confirmLabel={t('accuse.confirmButton')}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          if (picked) accuse.mutate(picked)
        }}
      >
        <p>{t('accuse.confirmText')}</p>
      </ConfirmDialog>
    </section>
  )
}
