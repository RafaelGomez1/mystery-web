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
  attemptsLeft: number
  /** Characters already ruled out. */
  accused: readonly string[]
  /** The one ruled out a moment ago: its stamp animates. */
  freshId?: string
}

/**
 * The accusation, once the Lead has opened it (the yellow card on the last stage): the portraits are the input.
 * Pick one, confirm, accuse. On a laptop every suspect fits on screen; the pick and the action share one bar.
 */
export function AccusePanel({ investigationId, caseId, attemptsLeft, accused, freshId }: Props) {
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
    queryFn: () => api.searchCharacters('LEAD', caseId, investigationId),
  })
  const name = characters.data?.find((c) => c.id === picked)?.name ?? ''
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] })

  const accuse = useMutation({
    mutationFn: async (characterId: string) => api.solve((await getTokens()).accessToken, investigationId, characterId),
    // The 204 does not say who was right: the verdict arrives as an event and the state is read again.
    onSuccess: (_, characterId) => {
      setChosen('')
      setSubmitted((ids) => (ids.includes(characterId) ? ids : [...ids, characterId]))
    },
    onSettled: refresh,
  })

  const canAccuse = can('investigations:solve')
  const last = characters.data?.find((c) => c.id === freshId)

  return (
    <section className="accuse" aria-labelledby="accuse-title">
      <div className="accuse__rules">
        <h2 className="sr-only" id="accuse-title">
          {t('accuse.title')}
        </h2>
        <AttemptPips left={attemptsLeft} />
        <p className="panel__muted">{t('accuse.intro')}</p>
      </div>
      <div className="sr-only" role="status" aria-live="polite">
        {last ? t('accusation.announceWrong', { name: last.name }) : ''}
      </div>

      {characters.isError ? (
        <div className="notice accuse__grid-note" role="alert">
          <span>{errorMessage(characters.error)}</span>
          <button type="button" className="btn btn--secondary" onClick={() => void characters.refetch()}>
            {t('common.retry')}
          </button>
        </div>
      ) : (
        <AccusationGrid
          scale="lead"
          fit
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

      <div className="accuse__bar">
        {picked ? (
          <p className="accuse__who">
            <span className="label">{t('accuse.picked')}</span>
            <span className="accuse__name">{name}</span>
          </p>
        ) : (
          <p className="panel__muted accuse__hint">{t('accuse.pickHint')}</p>
        )}
        <div className="accuse__acts">
          {picked && (
            <button type="button" className="btn btn--secondary accuse__change" onClick={() => setChosen('')}>
              {t('accuse.change')}
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary"
            disabled={!picked || accuse.isPending || !canAccuse}
            aria-describedby={!canAccuse ? 'accuse-reason' : undefined}
            onClick={() => setConfirming(true)}
          >
            {accuse.isPending ? t('accuse.sending') : picked ? t('accuse.send', { name }) : t('accuse.pick')}
          </button>
        </div>
        {!canAccuse && (
          <p className="reason" id="accuse-reason">
            {t('accuse.noScope')}
          </p>
        )}
        {accuse.isError && (
          <div className="notice" role="alert">
            <strong>{t('accuse.failed')}</strong>
            <span>{errorMessage(accuse.error)}</span>
          </div>
        )}
      </div>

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
