import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { api, ApiError } from '../api/client'
import { errorMessage } from '../i18n'
import { useCases } from '../api/hooks'
import { useLeadAuth } from '../auth/useLeadAuth'
import { IconBadge, IconFolder, IconPeople, IconPhone, IconPin } from '../components/Icons'
import { Board } from '../components/Board'
import { AbandonButton } from '../components/AbandonButton'
import { AccusePanel } from '../components/AccusePanel'
import { PhoneFeed } from '../components/PhoneFeed'
import { EvidenceGallery } from '../components/EvidenceGallery'
import { HintsIndicator } from '../components/HintsIndicator'
import { StageActions } from '../components/StageActions'
import { StageBar } from '../components/StageBar'
import { InvitePanel } from '../components/InvitePanel'
import { MembersList } from '../components/MembersList'
import { StatusPanel } from '../components/StatusPanel'
import { useInvestigationStream } from '../live/useInvestigationStream'
import { seatStore } from '../seat/seatStore'

const SECTIONS = [
  { id: 'actions', Icon: IconBadge },
  { id: 'case', Icon: IconFolder },
  { id: 'board', Icon: IconPin },
  { id: 'members', Icon: IconPeople },
  { id: 'phone', Icon: IconPhone },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

export default function Desk() {
  const { t } = useTranslation()
  const { investigationId = '' } = useParams()
  const [active, setActive] = useState<SectionId>('actions')
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const seat = seatStore.get(investigationId)
  const displayCode = seatStore.displayCode(investigationId)

  const state = useQuery({
    queryKey: ['investigation', investigationId],
    enabled: Boolean(seat),
    retry: false,
    queryFn: () => api.findInvestigation(investigationId),
  })

  // A 401 is ambiguous: the cookie is missing, or the investigation is over. The lead can tell which by taking
  // the seat again (Bearer): it succeeds and sets the cookie if the investigation is still ongoing, and fails if not.
  const { getTokens } = useLeadAuth()
  const unauthorized = state.error instanceof ApiError && state.error.status === 401
  const isLead = seat?.role === 'LEAD'
  const recover = useMutation({
    mutationFn: async () => {
      const { accessToken } = await getTokens()
      await api.registerLead(accessToken, investigationId)
      await state.refetch()
    },
  })
  const { mutate: startRecovery, isIdle: recoveryIdle } = recover
  useEffect(() => {
    if (unauthorized && isLead && recoveryIdle) startRecovery()
  }, [unauthorized, isLead, recoveryIdle, startRecovery])
  const recovering = isLead && (recover.isIdle || recover.isPending)

  const cases = useCases()
  const caseTitle = cases.data?.find((c) => c.id === state.data?.caseId)?.title

  const streamState = useInvestigationStream(investigationId, Boolean(seat))

  if (unauthorized && recovering) return <StatusPanel tone="loading" title={t('desk.reconnecting')} />

  const gone = !seat || unauthorized
  if (gone) {
    return (
      <StatusPanel
        tone="empty"
        title={t('desk.abandoned')}
        text={t('desk.abandonedText')}
        actions={[]}
      >
        <Link className="btn btn--primary" to="/lead">
          {t('desk.toCases')}
        </Link>
      </StatusPanel>
    )
  }

  if (state.isError && !state.data) {
    return (
      <StatusPanel
        tone="error"
        title={t('desk.loadFailed')}
        text={errorMessage(state.error)}
        actions={[{ label: t('common.retry'), onClick: () => void state.refetch() }]}
      >
        <Link className="btn btn--secondary" to="/lead">
          {t('desk.toCases')}
        </Link>
      </StatusPanel>
    )
  }

  const status = state.data?.status
  if (status === 'FINISHED' || status === 'CANCELED') {
    const key = status === 'CANCELED' ? 'canceled' : state.data?.accusationAttemptsLeft === 0 ? 'exhausted' : 'solved'
    return (
      <StatusPanel tone="empty" title={t(`end.${key}Title`)} text={t(`end.${key}Text`)} actions={[]}>
        <Link className="btn btn--primary" to="/lead">
          {t('desk.toCases')}
        </Link>
      </StatusPanel>
    )
  }

  const stage = state.data?.currentStage
  const stageText = state.isError ? t('desk.stageError') : t('desk.stageLoading')

  const onTabKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = SECTIONS[(index + step + SECTIONS.length) % SECTIONS.length].id
    setActive(next)
    tabRefs.current[next]?.focus()
  }

  return (
    <div className="desk">
      <StageBar caseTitle={caseTitle} stage={stage} loadingText={stageText} stream={streamState} />

      <div className="desk__tabs" role="tablist" aria-label={t('desk.tabsLabel')}>
        {SECTIONS.map(({ id, Icon }, index) => (
          <button
            key={id}
            ref={(el) => {
              tabRefs.current[id] = el
            }}
            type="button"
            role="tab"
            id={`tab-${id}`}
            className="tab"
            aria-selected={active === id}
            aria-controls={`panel-${id}`}
            tabIndex={active === id ? 0 : -1}
            onClick={() => setActive(id)}
            onKeyDown={(e) => onTabKey(e, index)}
          >
            <Icon size={24} />
            <span>{t(`desk.tabs.${id}`)}</span>
          </button>
        ))}
      </div>

      <main className="desk__panels" id="main">
        {SECTIONS.map(({ id }) => (
          <section
            key={id}
            id={`panel-${id}`}
            role="tabpanel"
            className={`panel panel--${id}${active === id ? ' is-active' : ''}`}
            aria-labelledby={`tab-${id}`}
          >
            <h2 className="panel__title">
              {t(`desk.tabs.${id}`)}
            </h2>
            {id === 'actions' && (
              <>
              {stage && <StageActions investigationId={investigationId} stage={stage} />}
              {stage && state.data && stage.number >= stage.totalStages && (
                <AccusePanel
                  investigationId={investigationId}
                  caseId={state.data.caseId}
                  attemptsLeft={state.data.accusationAttemptsLeft ?? 3}
                />
              )}
              <div className="code-card">
                <p className="code-card__label">{t('desk.displayCode')}</p>
                {displayCode ? (
                  <p className="code-card__code">
                    <span className="sr-only">{displayCode.split('').join(' ')}</span>
                    <span aria-hidden="true">{displayCode.slice(0, 4)}</span>
                    <span aria-hidden="true">{displayCode.slice(4)}</span>
                  </p>
                ) : (
                  <p className="panel__soon">{t('desk.displayCodeHidden')}</p>
                )}
                {displayCode && <p className="code-card__hint">{t('desk.displayCodeHint')}</p>}
                <p className="code-card__hint">{t('desk.otherDevice')}</p>
              </div>
              <InvitePanel investigationId={investigationId} />
              <AbandonButton investigationId={investigationId} />
              </>
            )}
            {id === 'members' && <MembersList investigationId={investigationId} />}
            {id === 'case' && stage && (
              <>
                <HintsIndicator stage={stage} />
                <EvidenceGallery investigationId={investigationId} currentStage={stage.number} />
              </>
            )}
            {id === 'board' && state.data && <Board investigationId={investigationId} caseId={state.data.caseId} />}
            {id === 'phone' && <PhoneFeed investigationId={investigationId} />}
          </section>
        ))}
      </main>
    </div>
  )
}
