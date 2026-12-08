import { useMutation } from '@tanstack/react-query'
import { useState, type ReactElement, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { api, type CaseSummary } from '../api/client'
import { useCases } from '../api/hooks'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useStalled } from '../auth/useStalled'
import { errorMessage } from '../i18n'
import { AppHeader } from '../components/AppHeader'
import { StatusPanel } from '../components/StatusPanel'
import { seatStore } from '../seat/seatStore'

/** Desk backdrop of the case list: the sign-in stripes plus a lamp spot, behind the content only. */
function CaseRoom({ children }: { children: ReactNode }) {
  return <div className="lead-room case-room">{children}</div>
}

/** How long the case list may load before offering a retry. */
const SLOW_MS = 8_000

function CaseCard({
  item,
  busy,
  disabled,
  primary,
  error,
  onOpen,
}: {
  item: CaseSummary
  primary: boolean
  busy: boolean
  disabled: boolean
  /** Why opening this case failed: shown on the card the Lead just tapped. */
  error?: unknown
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation()
  const [coverFailed, setCoverFailed] = useState(false)
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(new Date(item.purchasedAt))
  return (
    <li className="case">
      <div className="case__cover">
        {coverFailed ? (
          <span className="case__nocover">
            <strong>{item.title}</strong>
            <small>{t('cases.coverMissing')}</small>
          </span>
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
      <div className="case__body">
        <h2 className="case__title">{item.title}</h2>
        <p className="case__meta">{t('cases.purchased', { date })}</p>
        <button
          type="button"
          className={`btn btn--${primary ? 'primary' : 'secondary'}`}
          onClick={onOpen}
          disabled={disabled}
          aria-label={`${t('cases.open')}: ${item.title}`}
        >
          {busy ? t('cases.opening') : t('cases.open')}
        </button>
        {error !== undefined && (
          <div className="notice" role="alert">
            <strong>{t('cases.openFailedTitle')}</strong>
            <span>{errorMessage(error)}</span>
          </div>
        )}
      </div>
    </li>
  )
}

export default function CaseList() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { getTokens } = useLeadAuth()

  const cases = useCases()
  const slow = useStalled(cases.isPending, SLOW_MS)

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

  const withHeader = (panel: ReactElement) => (
    <CaseRoom>
      <AppHeader />
      {panel}
    </CaseRoom>
  )

  if (cases.isPending) {
    return withHeader(
      <StatusPanel
        lead
        tone="loading"
        title={t('cases.loadingTitle')}
        text={slow ? t('cases.slowText') : undefined}
        actions={slow ? [{ label: t('common.retry'), variant: 'secondary', onClick: () => void cases.refetch() }] : undefined}
      />,
    )
  }
  if (cases.isError) {
    return withHeader(
      <StatusPanel
        lead
        tone="error"
        title={t('cases.errorTitle')}
        text={errorMessage(cases.error)}
        actions={[{ label: t('common.retry'), onClick: () => void cases.refetch() }]}
      />,
    )
  }
  if (cases.data.length === 0) {
    return withHeader(<StatusPanel lead tone="empty" title={t('cases.emptyTitle')} text={t('cases.emptyText')} />)
  }

  return (
    <CaseRoom>
      <AppHeader />
      <main className="lead-page" id="main">
        <header className="masthead">
          <span className="rule-red" aria-hidden="true" />
          <h1 className="display">{t('cases.title')}</h1>
          <p className="challenge">{t('cases.lead')}</p>
        </header>
        <ul className="cases">
          {cases.data.map((item) => (
            <CaseCard
              key={item.id}
              item={item}
              busy={open.isPending && open.variables === item.id}
              disabled={open.isPending}
              primary={cases.data.length === 1}
              error={open.isError && open.variables === item.id ? open.error : undefined}
              onOpen={() => open.mutate(item.id)}
            />
          ))}
        </ul>
      </main>
    </CaseRoom>
  )
}
