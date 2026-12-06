import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type InvestigationState } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'

export function AccusePanel({
  investigationId,
  caseId,
  attemptsLeft,
}: {
  investigationId: string
  caseId: string
  attemptsLeft: number
}) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [picked, setPicked] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [wrong, setWrong] = useState<{ name: string; left: number } | null>(null)

  const characters = useQuery({
    queryKey: ['characters', caseId, investigationId],
    queryFn: () => api.searchCharacters(caseId, investigationId),
  })
  const name = characters.data?.find((c) => c.id === picked)?.name ?? ''

  const accuse = useMutation({
    mutationFn: async (characterId: string) => api.solve((await getTokens()).accessToken, investigationId, characterId),
    onSuccess: async () => {
      // The 204 does not say who was right: the outcome is read from the refreshed state.
      const accusedName = name
      const now: InvestigationState = await queryClient.fetchQuery({
        queryKey: ['investigation', investigationId],
        queryFn: () => api.findInvestigation(investigationId),
        staleTime: 0,
      })
      if (now.status === 'ONGOING' && now.accusationAttemptsLeft !== undefined && now.accusationAttemptsLeft < attemptsLeft) {
        setWrong({ name: accusedName, left: now.accusationAttemptsLeft })
      }
      setPicked('')
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] }),
  })

  const allowed = can('investigations:solve')

  return (
    <section className="accuse" aria-labelledby="accuse-title">
      <h3 className="section-title" id="accuse-title">
        {t('accuse.title')}
      </h3>
      <p className="panel__muted">{t('accuse.intro')}</p>
      <p className="board__count" aria-live="polite">
        {t('accuse.attempts', { count: attemptsLeft })}
      </p>
      {wrong && (
        <p className="notice" role="status">
          {t('accuse.wrong', { name: wrong.name, count: wrong.left })}
        </p>
      )}

      {characters.isError ? (
        <div className="notice" role="alert">
          <span>{errorMessage(characters.error)}</span>
          <button type="button" className="btn btn--secondary" onClick={() => void characters.refetch()}>
            {t('common.retry')}
          </button>
        </div>
      ) : (
        <fieldset className="suspects">
          <legend className="sr-only">{t('accuse.pick')}</legend>
          {(characters.data ?? []).map((c) => (
            <label className={`suspect${picked === c.id ? ' is-picked' : ''}`} key={c.id}>
              <input
                type="radio"
                name="suspect"
                value={c.id}
                checked={picked === c.id}
                disabled={accuse.isPending}
                onChange={() => setPicked(c.id)}
              />
              <img src={c.imageUrl} alt="" width={64} height={84} />
              <span>{c.name}</span>
            </label>
          ))}
        </fieldset>
      )}

      <button
        type="button"
        className="btn btn--primary"
        disabled={!picked || accuse.isPending || !allowed}
        onClick={() => setConfirming(true)}
      >
        {accuse.isPending ? t('accuse.sending') : picked ? t('accuse.send', { name }) : t('accuse.pick')}
      </button>
      {!allowed && <p className="reason">{t('accuse.noScope')}</p>}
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
          setWrong(null)
          accuse.mutate(picked)
        }}
      >
        <p>{t('accuse.confirmText')}</p>
      </ConfirmDialog>
    </section>
  )
}
