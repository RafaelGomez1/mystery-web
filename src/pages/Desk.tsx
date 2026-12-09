import { useMutation, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { accusedIds, attemptsLeftOf, characterById, verdictFor, type Verdict } from '../accusation/accusationModel'
import { api, ApiError } from '../api/client'
import { errorMessage } from '../i18n'
import { useCases } from '../api/hooks'
import { useLeadAuth } from '../auth/useLeadAuth'
import { APP_NAME } from '../config'
import { IconFolder, IconLogOut, IconMagnifier, IconPeople, IconPin } from '../components/Icons'
import { Board } from '../components/Board'
import { AbandonButton } from '../components/AbandonButton'
import { AccusePanel } from '../components/AccusePanel'
import { EvidenceGallery } from '../components/EvidenceGallery'
import { StageActions } from '../components/StageActions'
import { ConnectionLamp } from '../components/ConnectionLamp'
import { HelpTip } from '../components/HelpTip'
import { InvitePanel } from '../components/InvitePanel'
import { MembersList } from '../components/MembersList'
import { StatusPanel } from '../components/StatusPanel'
import { VerdictSheet } from '../components/VerdictSheet'
import { useInvestigationStream, type StreamEvent } from '../live/useInvestigationStream'
import { seatStore } from '../seat/seatStore'

const SECTIONS = [
  { id: 'investigation', Icon: IconMagnifier },
  { id: 'evidence', Icon: IconFolder },
  { id: 'board', Icon: IconPin },
  { id: 'room', Icon: IconPeople },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

export default function Desk() {
  const { t } = useTranslation()
  const { investigationId = '' } = useParams()
  const [active, setActive] = useState<SectionId>('investigation')
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const seat = seatStore.get(investigationId, 'LEAD')
  const displayCode = seatStore.displayCode(investigationId)

  const state = useQuery({
    queryKey: ['investigation', investigationId],
    enabled: Boolean(seat),
    retry: false,
    queryFn: () => api.findInvestigation('LEAD', investigationId),
  })

  // A 401 is ambiguous: the cookie is missing, or the investigation is over. The lead can tell which by taking
  // the seat again (Bearer): it succeeds and sets the cookie if the investigation is still ongoing, and fails if not.
  const { getTokens, userName, signOut } = useLeadAuth()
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
  // Same cache entry as the members list. "In the room" means registered: the API has no presence.
  const members = useQuery({
    queryKey: ['members', investigationId],
    enabled: Boolean(seat),
    queryFn: () => api.searchMembers('LEAD', investigationId),
  })
  const memberCount = members.data?.filter((m) => m.role !== 'DISPLAY').length ?? 0
  const caseTitle = cases.data?.find((c) => c.id === state.data?.caseId)?.title

  // The verdict of the last accusation, from the live event only (a refresh reads the state instead).
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [liveWrong, setLiveWrong] = useState<string[]>([])
  const onEvent = useCallback((event: StreamEvent) => {
    const next = verdictFor(event)
    if (!next || event.replayed) return
    setVerdict(next)
    if (next.kind !== 'solved') setLiveWrong((ids) => (ids.includes(next.characterId) ? ids : [...ids, next.characterId]))
    if (next.kind !== 'wrong') setSheetOpen(true)
  }, [])
  const streamState = useInvestigationStream(investigationId, 'LEAD', Boolean(seat), onEvent)
  const caseId = state.data?.caseId
  const characters = useQuery({
    queryKey: ['characters', caseId, investigationId],
    enabled: Boolean(seat && caseId && sheetOpen),
    queryFn: () => api.searchCharacters('LEAD', caseId as string, investigationId),
  })

  if (unauthorized && recovering) return <StatusPanel lead tone="loading" title={t('desk.reconnecting')} />

  const gone = !seat || unauthorized
  if (gone) {
    return (
      <StatusPanel
        lead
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
        lead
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
      <>
        <StatusPanel lead tone="empty" title={t(`end.${key}Title`)} text={t(`end.${key}Text`)} actions={[]}>
          <Link className="btn btn--primary" to="/lead">
            {t('desk.toCases')}
          </Link>
        </StatusPanel>
        {sheetOpen && verdict && verdict.kind !== 'wrong' && (
          <VerdictSheet
            kind={verdict.kind}
            culprit={verdict.kind === 'solved' ? characterById(characters.data ?? [], verdict.characterId) : undefined}
            onDismiss={() => setSheetOpen(false)}
          />
        )}
      </>
    )
  }

  const stage = state.data?.currentStage
  const stageText = state.isError ? t('desk.stageError') : t('desk.stageLoading')

  const select = (id: SectionId) => setActive(id)
  const onTabKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = SECTIONS[(index + step + SECTIONS.length) % SECTIONS.length].id
    select(next)
    tabRefs.current[next]?.focus()
  }

  // The accusation is open (only possible on the last stage): the investigation panel becomes the suspect board.
  const accusing = Boolean(stage?.isLastStage && state.data?.accusationStartedAt)
  const accused = accusedIds([...(state.data?.accusedCharacters ?? []), ...liveWrong], verdict)

  const challenge = stage?.challenge
  const text = challenge && 'text' in challenge ? (challenge.text as string) : undefined
  const prompt = stage ? (text ?? t('stage.finalPrompt')) : undefined

  return (
    <div className="desk">
      <header className="desk__top">
        <Link to="/lead" className="brand" translate="no">
          {APP_NAME}
        </Link>
        <div className="desk__room">
          <ConnectionLamp state={streamState} />
          <button type="button" className="chip" onClick={() => select('room')}>
            <IconPeople size={18} />
            <span>{t('desk.roomCount', { count: memberCount })}</span>
          </button>
        </div>
      </header>

      <aside className="desk__rail">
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
              onClick={() => select(id)}
              onKeyDown={(e) => onTabKey(e, index)}
            >
              <Icon size={24} />
              <span>{t(`desk.tabs.${id}`)}</span>
            </button>
          ))}
        </div>
      </aside>

      <main className="desk__main" id="main">
        {SECTIONS.map(({ id }) => (
          <section
            key={id}
            id={`panel-${id}`}
            role="tabpanel"
            className={`panel panel--${id}${active === id ? ' is-active' : ''}${id === 'investigation' && accusing ? ' is-accusing' : ''}`}
            aria-labelledby={`tab-${id}`}
          >
            {id === 'investigation' && <h2 className="panel__title">{t(`desk.tabs.${id}`)}</h2>}

            {id === 'investigation' && (
              <div className={`stage${accusing ? ' stage--accusing' : ''}`}>
                <section className="section mast masthead" aria-label={t('desk.title')}>
                  <span className="rule-red" aria-hidden="true" />
                  <h1 className="display">{stage?.title ?? caseTitle ?? t('desk.title')}</h1>
                  <p className="label dateline">
                    {[caseTitle, stage ? t('desk.stage', { number: stage.number, total: stage.totalStages }) : stageText]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {prompt && <p className="challenge">{prompt}</p>}
                  {stage && (
                    <ol className="steps" aria-hidden="true">
                      {Array.from({ length: stage.totalStages }, (_, i) => (
                        <li key={i} className={i < stage.number ? 'is-done' : undefined} />
                      ))}
                    </ol>
                  )}
                </section>
                {stage && <StageActions investigationId={investigationId} stage={stage} accusing={accusing} />}
                {accusing && state.data && (
                  <AccusePanel
                    investigationId={investigationId}
                    caseId={state.data.caseId}
                    accused={accused}
                    attemptsLeft={attemptsLeftOf(state.data.accusationAttemptsLeft, accused)}
                    freshId={verdict?.kind === 'wrong' ? verdict.characterId : undefined}
                  />
                )}
              </div>
            )}

            {id === 'evidence' && stage && (
              <>
                <section className="masthead section">
                  <span className="rule-red" aria-hidden="true" />
                  <h2 className="display">{t('desk.tabs.evidence')}</h2>
                </section>
                <EvidenceGallery investigationId={investigationId} role="LEAD" currentStage={stage.number} variant="files" />
              </>
            )}

            {id === 'board' && state.data && (
              <>
                <section className="masthead section">
                  <span className="rule-red" aria-hidden="true" />
                  <h2 className="display">{t('desk.tabs.board')}</h2>
                </section>
                <Board investigationId={investigationId} caseId={state.data.caseId} caseTitle={caseTitle} />
              </>
            )}

            {id === 'room' && (
              <>
                <section className="masthead section">
                  <span className="rule-red" aria-hidden="true" />
                  <div className="masthead__row">
                    <h2 className="display">{t('desk.tabs.room')}</h2>
                    <AbandonButton investigationId={investigationId} />
                  </div>
                </section>
                <div className="room">
                  <div className="room__top">
                    {displayCode ? (
                      <section className="stub" aria-labelledby="display-title">
                        <span className="stub__side" aria-hidden="true">
                          <span>{t('desk.displayStub')}</span>
                        </span>
                        <div className="stub__body">
                          <div className="label-row">
                            <h3 className="label" id="display-title">
                              {t('desk.displayCode')}
                            </h3>
                            <HelpTip label={t('desk.displayHelpLabel')}>
                              <p>{t('desk.displayCodeHint')}</p>
                              <p>{t('desk.otherDevice')}</p>
                            </HelpTip>
                          </div>
                          <p className="code" translate="no">
                            <span className="sr-only">{displayCode.split('').join(' ')}</span>
                            <span aria-hidden="true">{displayCode.slice(0, 4)}</span>
                            <span aria-hidden="true">{displayCode.slice(4)}</span>
                          </p>
                          <p className="stub__hint">{t('desk.displayCodeHint')}</p>
                        </div>
                      </section>
                    ) : (
                      <section className="stub-hidden" aria-labelledby="display-title">
                        <h3 className="title" id="display-title">
                          {t('desk.displayTitle')}
                        </h3>
                        <p>{t('desk.displayCodeHidden')}</p>
                      </section>
                    )}
                    <InvitePanel investigationId={investigationId} />
                  </div>
                  <MembersList investigationId={investigationId} />
                  <section className="account" aria-labelledby="account-title">
                    <h3 className="sr-only" id="account-title">
                      {t('desk.accountTitle')}
                    </h3>
                    <span className="account__avatar" aria-hidden="true">
                      {(userName ?? t('header.defaultName')).charAt(0).toUpperCase()}
                    </span>
                    <div className="account__who">
                      <span className="account__name" translate="no">
                        {userName ?? t('header.defaultName')}
                      </span>
                      <span className="label">{t('desk.accountSignedIn')}</span>
                    </div>
                    <button type="button" className="btn btn--secondary account__out" onClick={() => void signOut()}>
                      <IconLogOut size={18} />
                      <span>{t('common.signOut')}</span>
                    </button>
                  </section>
                </div>
              </>
            )}
          </section>
        ))}
      </main>
    </div>
  )
}
