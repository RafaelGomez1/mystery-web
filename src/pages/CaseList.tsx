import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { api, type CaseSummary } from '../api/client'
import { useCases } from '../api/hooks'
import { useLeadAuth } from '../auth/useLeadAuth'
import { errorMessage } from '../i18n'
import { StatusPanel } from '../components/StatusPanel'
import { seatStore } from '../seat/seatStore'

function CaseCard({
  item,
  busy,
  disabled,
  onOpen,
}: {
  item: CaseSummary
  busy: boolean
  disabled: boolean
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation()
  const [coverFailed, setCoverFailed] = useState(false)
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(new Date(item.purchasedAt))
  return (
    <li className="case-card">
      <div className="case-card__cover">
        {coverFailed ? (
          <span className="case-card__nocover">{t('cases.coverMissing')}</span>
        ) : (
          <img
            src={item.coverUrl}
            alt={t('cases.coverAlt', { title: item.title })}
            width={300}
            height={400}
            loading="lazy"
            onError={() => setCoverFailed(true)}
          />
        )}
      </div>
      <div className="case-card__body">
        <h2 className="case-card__title">{item.title}</h2>
        <p className="case-card__meta">{t('cases.purchased', { date })}</p>
        <button
          type="button"
          className="btn btn--primary"
          onClick={onOpen}
          disabled={disabled}
          aria-label={`${t('cases.open')}: ${item.title}`}
        >
          {busy ? t('cases.opening') : t('cases.open')}
        </button>
      </div>
    </li>
  )
}

export default function CaseList() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { getTokens } = useLeadAuth()

  const cases = useCases()

  const open = useMutation({
    mutationFn: async (caseId: string) => {
      const { accessToken } = await getTokens()
      // Idempotent: returns the ongoing investigation of the case, or starts one (both answer 200).
      const investigation = await api.createInvestigation(accessToken, caseId)
      const member = await api.registerLead(accessToken, investigation.id)
      seatStore.save(
        { investigationId: investigation.id, memberId: member.id, role: 'LEAD' },
        investigation.displayCode,
      )
      return investigation
    },
    onSuccess: (investigation) => navigate(`/lead/${investigation.id}`),
  })

  if (cases.isPending) return <StatusPanel tone="loading" title={t('cases.loadingTitle')} />
  if (cases.isError) {
    return (
      <StatusPanel
        tone="error"
        title={t('cases.errorTitle')}
        text={errorMessage(cases.error)}
        actions={[{ label: t('common.retry'), onClick: () => void cases.refetch() }]}
      />
    )
  }
  if (cases.data.length === 0) {
    return <StatusPanel tone="empty" title={t('cases.emptyTitle')} text={t('cases.emptyText')} />
  }

  return (
    <main className="lead-page" id="main">
      <header className="lead-page__head">
        <h1 className="lead-page__title">{t('cases.title')}</h1>
        <p className="lead-page__lead">{t('cases.lead')}</p>
      </header>
      {open.isError && (
        <div className="notice" role="alert">
          <strong>{t('cases.openFailedTitle')}</strong>
          <span>{errorMessage(open.error)}</span>
        </div>
      )}
      <ul className="case-grid">
        {cases.data.map((item) => (
          <CaseCard
            key={item.id}
            item={item}
            busy={open.isPending && open.variables === item.id}
            disabled={open.isPending}
            onOpen={() => open.mutate(item.id)}
          />
        ))}
      </ul>
    </main>
  )
}
