import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'

export function AbandonButton({ investigationId }: { investigationId: string }) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const abandon = useMutation({
    mutationFn: async () => api.abandon((await getTokens()).accessToken, investigationId),
    // Either way the state is re-read: a canceled investigation answers 401 or CANCELED and the desk shows the end screen.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] }),
  })

  return (
    <div className="abandon">
      <button
        type="button"
        className="btn btn--danger"
        disabled={abandon.isPending || !can('investigations:abandon')}
        title={can('investigations:abandon') ? undefined : t('actions.noScope')}
        onClick={() => setOpen(true)}
      >
        {abandon.isPending ? t('abandon.working') : t('abandon.button')}
      </button>
      {abandon.isError && (
        <div className="notice" role="alert">
          <strong>{t('abandon.failed')}</strong>
          <span>{errorMessage(abandon.error)}</span>
        </div>
      )}
      <ConfirmDialog
        open={open}
        title={t('abandon.title')}
        confirmLabel={t('abandon.confirm')}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false)
          abandon.mutate()
        }}
      >
        <p>{t('abandon.text')}</p>
      </ConfirmDialog>
    </div>
  )
}
