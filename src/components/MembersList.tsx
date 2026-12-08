import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'
import { IconButton } from './IconButton'
import { IconBadge, IconMagnifier, IconPeople, IconTrash } from './Icons'

export function MembersList({ investigationId }: { investigationId: string }) {
  const { t, i18n } = useTranslation()
  const members = useQuery({
    queryKey: ['members', investigationId],
    queryFn: () => api.searchMembers('LEAD', investigationId),
  })

  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [target, setTarget] = useState<{ id: string; name: string; display: boolean } | null>(null)
  const remove = useMutation({
    mutationFn: async (memberId: string) => api.removeMember((await getTokens()).accessToken, investigationId, memberId),
    onSettled: () => {
      setTarget(null)
      void queryClient.invalidateQueries({ queryKey: ['members', investigationId] })
    },
  })

  if (members.isPending) return <p className="panel__muted">{t('members.loading')}</p>
  if (members.isError) {
    return (
      <div className="notice" role="alert">
        <span>{errorMessage(members.error)}</span>
        <button type="button" className="btn btn--secondary" onClick={() => void members.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    )
  }

  const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' })
  // "In" means registered: the API has no presence, so this never claims someone is online.
  const count = members.data.filter((m) => m.role !== 'DISPLAY').length

  return (
    <div className="members">
      <p className="members__count" aria-live="polite">
        {t('members.count', { count })}
      </p>
      <ul className="members__list">
        {members.data.map((m) => {
          const Icon = m.role === 'LEAD' ? IconBadge : m.role === 'DISPLAY' ? IconMagnifier : IconPeople
          const label =
            m.role === 'LEAD' ? t('members.lead') : m.role === 'DISPLAY' ? t('members.display') : (m.name ?? t('members.detective'))
          return (
            <li className="member" key={m.id}>
              <span className="member__icon">
                <Icon size={22} />
              </span>
              <span className="member__name">{label}</span>
              <span className="member__time">{t('members.since', { time: time.format(new Date(m.registeredAt)) })}</span>
              {m.role !== 'LEAD' && (
                <span className="member__remove">
                  <IconButton
                    icon={IconTrash}
                    label={remove.isPending && remove.variables === m.id ? t('members.removing') : t('members.removeLabel', { name: label })}
                    tip={t('members.remove')}
                    reason={can('members:remove') ? undefined : t('actions.noScope')}
                    disabled={remove.isPending || !can('members:remove')}
                    onClick={() => setTarget({ id: m.id, name: label, display: m.role === 'DISPLAY' })}
                  />
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {remove.isError && (
        <div className="notice" role="alert">
          <strong>{t('members.removeFailed')}</strong>
          <span>{errorMessage(remove.error)}</span>
        </div>
      )}
      <ConfirmDialog
        open={target !== null}
        title={t('members.removeTitle')}
        confirmLabel={t('members.removeConfirm')}
        onCancel={() => setTarget(null)}
        onConfirm={() => target && remove.mutate(target.id)}
      >
        <p>{target?.display ? t('members.removeDisplayText') : t('members.removeText', { name: target?.name })}</p>
      </ConfirmDialog>
    </div>
  )
}
