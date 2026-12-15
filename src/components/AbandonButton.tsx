import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'
import { IconButton } from './IconButton'
import { IconAbandon } from './Icons'

type Props = {
  investigationId: string
  /** The case is archived for good: the API will not let anyone read it again. */
  onAbandoned?: () => void
}

export function AbandonButton({ investigationId, onAbandoned }: Props) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const abandon = useMutation({
    mutationFn: async () => api.abandon((await getTokens()).accessToken, investigationId),
    onSuccess: onAbandoned,
    // Either way the state is re-read: after a failure it may have ended some other way.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] }),
  })

  return (
    <div className="abandon">
      <IconButton
        icon={IconAbandon}
        variant="danger"
        label={abandon.isPending ? t('abandon.working') : t('abandon.button')}
        reason={can('investigations:abandon') ? undefined : t('actions.noScope')}
        disabled={abandon.isPending || !can('investigations:abandon')}
        onClick={() => setOpen(true)}
      />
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
