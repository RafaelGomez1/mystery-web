import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router'
import type { FinaleKind } from '../accusation/finaleModel'
import { useCulprit } from '../accusation/useCulprit'
import { holdEnding } from '../accusation/endingGate'
import { api, ApiError, challengeStage, isIntroStage, type InvestigationState } from '../api/client'
import { ConnectionLamp } from '../components/ConnectionLamp'
import { DeskPanel, DeskShell } from '../components/DeskShell'
import { FinaleSheet } from '../components/FinaleSheet'
import { IconFolder, IconPeople } from '../components/Icons'
import { StatusPanel } from '../components/StatusPanel'
import { APP_NAME } from '../config'
import { TERMINAL_EVENTS, useInvestigationStream, type StreamEvent } from '../live/useInvestigationStream'
import { seatStore } from '../seat/seatStore'
import '../styles/detective.css'
import { CharactersView } from './CharactersView'
import { announcementKey, marksEvidenceAsNew, outcomeFor, type DetectiveTab, type Outcome } from './detectiveModel'
import { EvidenceView } from './EvidenceView'
import { IntroWait } from './IntroWait'
import { OutcomeSheet } from './OutcomeSheet'
import { TapeStrip, type StripKind } from './TapeStrip'

const SIGNED_URL_REFRESH_MS = 3 * 60 * 60 * 1000 // portraits are signed for 4 hours

export default function DetectiveLive() {
  const { t } = useTranslation()
  const { investigationId = '' } = useParams()
  const seat = seatStore.get(investigationId, 'DETECTIVE')
  const hasSeat = seat?.role === 'DETECTIVE'

  const [tab, setTab] = useState<DetectiveTab>('evidence')
  const [evidenceIsNew, setEvidenceIsNew] = useState(false)
  // A hint revealed while the detectives are looking: the newest card is marked until the stage changes or they leave.
  const [hintIsFresh, setHintIsFresh] = useState(false)
  // The same mark for a solution revealed while they are looking.
  const [solutionIsFresh, setSolutionIsFresh] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [announcement, setAnnouncement] = useState('')
  // Who the room has ruled out. Built from live events only: the API does not tell a detective (yet).
  const [ruledOut, setRuledOut] = useState<string[]>([])
  const [terminal, setTerminal] = useState<'ended' | 'canceled' | null>(null)
  const [wasOpen, setWasOpen] = useState(false)
  // The tape strip echoing the shared screen; `id` replays it for a second event of the same kind.
  const [strip, setStrip] = useState<{ kind: StripKind; from?: string; id: number } | null>(null)
  // How the case ended, known from the live event only (detectives are not told the attempts), and the finale sheet:
  // opened by that event (`live`) or again from the closed-case screen.
  const [ending, setEnding] = useState<FinaleKind | null>(null)
  const [sheet, setSheet] = useState<'live' | 'again' | null>(null)
  const queryClient = useQueryClient()

  const state = useQuery({
    queryKey: ['investigation', investigationId],
    enabled: hasSeat,
    retry: false,
    queryFn: async () => holdEnding(queryClient, investigationId, await api.findInvestigation('DETECTIVE', investigationId)),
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
      if (marksEvidenceAsNew(event, tab)) setEvidenceIsNew(true)
      if (event.type === 'stage.hintRevealed') setHintIsFresh(true)
      if (event.type === 'stage.solutionRevealed') setSolutionIsFresh(true)
      if (event.type === 'stage.unlocked') {
        setHintIsFresh(false)
        setSolutionIsFresh(false)
      }
      if (event.type === 'stage.unlocked' || event.type === 'stage.solutionRevealed') {
        const from = queryClient.getQueryData<InvestigationState>(['investigation', investigationId])?.currentStage?.id
        setStrip((s) => ({ kind: event.type === 'stage.unlocked' ? 'unlock' : 'solution', from, id: (s?.id ?? 0) + 1 }))
      }
      const next = outcomeFor(event)
      const end = event.type === 'accusation.succeeded' ? 'solved' : event.type === 'accusation.attemptsExhausted' ? 'exhausted' : null
      if (end) {
        // The end of the case gets the finale sheet, not the stamp of a single accusation.
        setEnding(end)
        setSheet('live')
        setOutcome(null)
      } else if (next) setOutcome(next)
      if (next?.kind === 'wrong' && next.characterId) {
        const id = next.characterId
        setRuledOut((ids) => (ids.includes(id) ? ids : [...ids, id]))
      }
      const key = announcementKey(event)
      if (key) setAnnouncement(t(key))
    },
    [tab, t, queryClient, investigationId, setSheet],
  )
  const stream = useInvestigationStream(investigationId, 'DETECTIVE', hasSeat, onEvent)
  if (stream === 'open' && !wasOpen) setWasOpen(true)
  const dismissOutcome = useCallback(() => setOutcome(null), [])
  const culprit = useCulprit('DETECTIVE', investigationId, hasSeat && (state.data?.status === 'FINISHED' || terminal === 'ended' || ending !== null))
  const endStrip = useCallback(() => setStrip(null), [])

  if (!hasSeat) return <Navigate to="/join" replace />

  const again = (
    <Link className="btn btn--primary" to="/join" onClick={() => seatStore.remove(investigationId, 'DETECTIVE')}>
      {t('detective.gone.again')}
    </Link>
  )

  const finished = state.data?.status === 'FINISHED' || terminal === 'ended' || ending !== null
  // The stream was cut with no word of why: this seat was removed. Checked before the 401, which the API also answers
  // to a removed seat (an archived case says so over the stream).
  if (stream === 'closed' && terminal === null && wasOpen && !finished) {
    return (
      <StatusPanel tone="empty" title={t('detective.removed.title')} text={t('detective.removed.text')}>
        {again}
      </StatusPanel>
    )
  }
  const unauthorized = state.error instanceof ApiError && state.error.status === 401
  if (terminal === 'canceled' || unauthorized) {
    return (
      <StatusPanel tone="empty" title={t('detective.gone.title')} text={t('detective.gone.text')}>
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

  const accused = outcome?.characterId ? characters.data?.find((c) => c.id === outcome.characterId) : undefined
  const charStatus = characters.isError ? 'error' : characters.isSuccess ? 'ready' : 'loading'
  const select = (next: DetectiveTab) => {
    setTab(next)
    if (next === 'evidence') setEvidenceIsNew(false)
    else {
      setHintIsFresh(false)
      setSolutionIsFresh(false)
    }
  }
  const hints = challengeStage(state.data?.currentStage)?.hints ?? []
  const freshHint = hintIsFresh && hints.length > 0 ? Math.max(...hints.map((h) => h.number)) : undefined
  const sections = [
    { id: 'evidence', Icon: IconFolder, label: t('detective.tabs.evidence'), newLabel: evidenceIsNew ? t('detective.tabs.new') : undefined },
    { id: 'suspects', Icon: IconPeople, label: t('detective.tabs.suspects') },
  ] as const
  const who = <p className="who" translate="no">{seat?.name ? t('detective.header.you', { name: seat.name }) : t('detective.header.anon')}</p>
  const brand = (
    <p className="brand" translate="no">
      {APP_NAME}
    </p>
  )

  const intro = isIntroStage(state.data?.currentStage) ? state.data.currentStage : undefined
  const status = (
    <>
      {who}
      <ConnectionLamp state={stream} />
    </>
  )

  const live = (
    <>
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
      {outcome && <OutcomeSheet outcome={outcome} accused={accused} onDismiss={dismissOutcome} />}
      {strip && !finished && <TapeStrip key={strip.id} kind={strip.kind} stage={challengeStage(state.data?.currentStage)} fromStageId={strip.from} onDone={endStrip} />}
    </>
  )

  if (finished) {
    const known = state.data?.accusationAttemptsLeft
    const kind: FinaleKind | 'closed' = ending ?? (known === 0 ? 'exhausted' : known !== undefined ? 'solved' : 'closed')
    const culpritId = culprit.data?.culprit.id
    const named = characters.data?.find((c) => c.id === culpritId) ?? culprit.data?.culprit
    const wrong = [...new Set([...(state.data?.accusedCharacters ?? []), ...ruledOut])]
      .filter((id) => id !== culpritId)
      .map((id) => characters.data?.find((c) => c.id === id)?.name ?? '')
      .filter(Boolean)
    // A case closed before anyone was accused has no story: the culprit endpoint answers, but nobody asked.
    const told = Boolean(state.data?.accusationStartedAt || ending || culprit.data)
    return (
      <div className="shell lead detective">
        <a className="skip-link" href="#main">
          {t('common.skipToContent')}
        </a>
        <header className="dend__top">
          {brand}
          {who}
        </header>
        <main className="dend" id="main">
          <section className="masthead" aria-labelledby="end-title">
            <span className="rule-red" aria-hidden="true" />
            <p className="dstamp dstamp--ok">{t('detective.end.stamp')}</p>
            <h1 className="display" id="end-title">
              {t('detective.end.title')}
            </h1>
            <p className="challenge">{named ? `${t('finale.who', { name: named.name })} ${t('detective.end.text')}` : t('detective.end.text')}</p>
            {told && (
              <button type="button" className="btn btn--primary dend__read" onClick={() => setSheet('again')}>
                {t('finale.read')}
              </button>
            )}
          </section>
        </main>
        {live}
        {sheet && (
          <FinaleSheet
            kind={kind}
            culprit={named}
            accused={wrong}
            walkthrough={culprit.data?.walkthrough}
            loading={culprit.isPending}
            failed={culprit.isError}
            onRetry={() => void culprit.refetch()}
            live={sheet === 'live'}
            onClose={() => setSheet(null)}
          />
        )}
      </div>
    )
  }

  if (intro) {
    // La escena inicial: no tabs, no case file. The top bar stays; the card waits for the Display's film.
    return (
      <div className="shell lead detective">
        <a className="skip-link" href="#main">
          {t('common.skipToContent')}
        </a>
        <div className="desk desk--intro">
          <header className="desk__top">
            {brand}
            <div className="desk__room">{status}</div>
          </header>
          <main className="desk__main" id="main" tabIndex={0}>
            <IntroWait stage={intro} />
          </main>
        </div>
        {live}
      </div>
    )
  }

  return (
    <div className="shell lead detective">
      <a className="skip-link" href="#main">
        {t('common.skipToContent')}
      </a>
      <DeskShell
        label={t('detective.tabs.label')}
        sections={sections}
        active={tab}
        onSelect={select}
        brand={brand}
        status={status}
      >
        <DeskPanel id="evidence" active={tab === 'evidence'}>
          <EvidenceView investigationId={investigationId} state={state.data} failed={state.isError} onRetry={() => void state.refetch()} freshHint={freshHint} freshSolution={solutionIsFresh} />
        </DeskPanel>
        <DeskPanel id="suspects" active={tab === 'suspects'}>
          <CharactersView characters={characters.data ?? []} ruledOut={[...new Set([...(state.data?.accusedCharacters ?? []), ...ruledOut])]} status={charStatus} onRetry={() => void characters.refetch()} />
        </DeskPanel>
      </DeskShell>
      {live}
    </div>
  )
}
