import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router'
import { api, ApiError } from '../api/client'
import { ConnectionLamp } from '../components/ConnectionLamp'
import { IconFolder, IconKey, IconPeople } from '../components/Icons'
import { StatusPanel } from '../components/StatusPanel'
import { APP_NAME } from '../config'
import { TERMINAL_EVENTS, useInvestigationStream, type StreamEvent } from '../live/useInvestigationStream'
import { seatStore } from '../seat/seatStore'
import { useMediaQuery } from '../display/useMediaQuery'
import '../styles/detective.css'
import { CaseView } from './CaseView'
import { CharactersView } from './CharactersView'
import { announcementKey, marksCaseAsNew, outcomeFor, TABS, type DetectiveTab, type Outcome } from './detectiveModel'
import { OutcomeSheet } from './OutcomeSheet'

const SIGNED_URL_REFRESH_MS = 3 * 60 * 60 * 1000 // portraits are signed for 4 hours

export default function DetectiveLive() {
  const { t } = useTranslation()
  const { investigationId = '' } = useParams()
  const seat = seatStore.get(investigationId, 'DETECTIVE')
  const hasSeat = seat?.role === 'DETECTIVE'
  const sideBySide = useMediaQuery('(min-width: 768px)')

  const [tab, setTab] = useState<DetectiveTab>('case')
  const [caseIsNew, setCaseIsNew] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [announcement, setAnnouncement] = useState('')
  // Who the room has ruled out. Built from live events only: the API does not tell a detective (yet).
  const [ruledOut, setRuledOut] = useState<string[]>([])
  const [terminal, setTerminal] = useState<'ended' | 'canceled' | null>(null)
  const [wasOpen, setWasOpen] = useState(false)

  const state = useQuery({
    queryKey: ['investigation', investigationId],
    enabled: hasSeat,
    retry: false,
    queryFn: () => api.findInvestigation('DETECTIVE', investigationId),
  })
  const caseId = state.data?.caseId
  const characters = useQuery({
    queryKey: ['characters', caseId, investigationId],
    enabled: Boolean(caseId),
    refetchInterval: SIGNED_URL_REFRESH_MS,
    queryFn: () => api.searchCharacters('DETECTIVE', caseId as string, investigationId),
  })

  const onEvent = useCallback(
    (event: StreamEvent) => {
      if (TERMINAL_EVENTS.has(event.type)) setTerminal(event.type === 'investigation.canceled' ? 'canceled' : 'ended')
      // A replayed event refreshed state already: no dot, no stamp, no announcement.
      if (event.replayed) return
      if (marksCaseAsNew(event, tab, sideBySide)) setCaseIsNew(true)
      const next = outcomeFor(event)
      if (next) setOutcome(next)
      if (next?.kind === 'wrong' && next.characterId) {
        const id = next.characterId
        setRuledOut((ids) => (ids.includes(id) ? ids : [...ids, id]))
      }
      const key = announcementKey(event)
      if (key) setAnnouncement(t(key))
    },
    [tab, sideBySide, t],
  )
  const stream = useInvestigationStream(investigationId, 'DETECTIVE', hasSeat, onEvent)
  if (stream === 'open' && !wasOpen) setWasOpen(true)
  const dismissOutcome = useCallback(() => setOutcome(null), [])

  if (!hasSeat) return <Navigate to="/join" replace />

  const again = (
    <Link className="btn btn--primary" to="/join" onClick={() => seatStore.remove(investigationId, 'DETECTIVE')}>
      {t('detective.gone.again')}
    </Link>
  )

  const unauthorized = state.error instanceof ApiError && state.error.status === 401
  if (terminal === 'canceled' || unauthorized) {
    return (
      <StatusPanel tone="empty" title={t('detective.gone.title')} text={t('detective.gone.text')}>
        {again}
      </StatusPanel>
    )
  }
  if (stream === 'closed' && terminal === null && wasOpen) {
    return (
      <StatusPanel tone="empty" title={t('detective.removed.title')} text={t('detective.removed.text')}>
        {again}
      </StatusPanel>
    )
  }
  if (state.isError && !state.data) {
    return (
      <StatusPanel tone="error" title={t('desk.loadFailed')} actions={[{ label: t('common.retry'), onClick: () => void state.refetch() }]}>
        {again}
      </StatusPanel>
    )
  }

  const finished = state.data?.status === 'FINISHED' || terminal === 'ended'
  const accused = outcome?.characterId ? characters.data?.find((c) => c.id === outcome.characterId) : undefined
  const charStatus = characters.isError ? 'error' : characters.isSuccess ? 'ready' : 'loading'
  const select = (next: DetectiveTab) => {
    setTab(next)
    if (next === 'case') setCaseIsNew(false)
  }

  return (
    <div className="detective">
      <a className="skip-link" href="#main">
        {t('common.skipToContent')}
      </a>
      <header className="dhead">
        <span className="dhead__brand">
          <IconKey size={22} /> <span className="dhead__brand-name" translate="no">{APP_NAME}</span>
        </span>
        <p className="dhead__who" translate="no">{seat?.name ? t('detective.header.you', { name: seat.name }) : t('detective.header.anon')}</p>
        {!finished && <ConnectionLamp state={stream} />}
      </header>

      <main className="dbody" id="main">
        {!finished && <h1 className="sr-only">{t('detective.title')}</h1>}
        {finished ? (
          <section className="notebook nb nb--end" aria-labelledby="end-title">
            <p className="dstamp dstamp--ok">{t('detective.end.stamp')}</p>
            <h1 className="nb__title" id="end-title">
              {t('detective.end.title')}
            </h1>
            <p className="nb__text">{t('detective.end.text')}</p>
          </section>
        ) : (
          <>
            {(sideBySide || tab === 'case') && (
              <div className="dcol" id="panel-case">
                <CaseView investigationId={investigationId} state={state.data} failed={state.isError} onRetry={() => void state.refetch()} />
              </div>
            )}
            {(sideBySide || tab === 'characters') && (
              <div className="dcol" id="panel-characters">
                <CharactersView characters={characters.data ?? []} ruledOut={[...new Set([...(state.data?.accusedCharacters ?? []), ...ruledOut])]} status={charStatus} onRetry={() => void characters.refetch()} />
              </div>
            )}
          </>
        )}
      </main>

      {!sideBySide && !finished && (
        <nav className="tabbar" aria-label={t('detective.tabs.label')}>
          {TABS.map((id) => {
            const active = tab === id
            const Icon = id === 'case' ? IconFolder : IconPeople
            return (
              <button key={id} type="button" className={`tabbar__tab${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined} aria-controls={active ? `panel-${id}` : undefined} onClick={() => select(id)}>
                <span className="tabbar__icon">
                  <Icon size={24} />
                  {id === 'case' && caseIsNew && (
                    <>
                      <span className="tabbar__dot" aria-hidden="true" />
                      <span className="sr-only">{t('detective.tabs.new')}</span>
                    </>
                  )}
                </span>
                {t(`detective.tabs.${id}`)}
              </button>
            )
          })}
        </nav>
      )}

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
      {outcome && <OutcomeSheet outcome={outcome} accused={accused} onDismiss={dismissOutcome} />}
    </div>
  )
}
