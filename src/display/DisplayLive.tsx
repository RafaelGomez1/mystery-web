import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router'
import { api, ApiError } from '../api/client'
import { EvidenceGallery } from '../components/EvidenceGallery'
import { StatusPanel } from '../components/StatusPanel'
import { TERMINAL_EVENTS, useInvestigationStream, type StreamEvent } from '../live/useInvestigationStream'
import { seatStore } from '../seat/seatStore'
import '../styles/display.css'
import { Desk } from './Desk'
import { buildColumns, VIEWS, type ViewId } from './displayModel'
import { PhoneDevice } from './PhoneDevice'
import { SoundGate } from './SoundGate'
import { cueFor, sound } from './sound'
import { StageBand } from './StageBand'
import { Takeover } from './Takeover'
import { useDisplayView } from './useDisplayView'
import { useMediaQuery } from './useMediaQuery'
import { useWallRoot } from './useWallRoot'
import { ViewNav } from './ViewNav'

const SIGNED_URL_REFRESH_MS = 3 * 60 * 60 * 1000 // portraits are signed for 4 hours

export default function DisplayLive() {
  const { t } = useTranslation()
  useWallRoot()
  const { investigationId = '' } = useParams()
  const seat = seatStore.get(investigationId)
  const hasSeat = seat?.role === 'DISPLAY'

  const [gate, setGate] = useState(true)
  const [terminal, setTerminal] = useState<'ended' | 'canceled' | null>(null)
  const [wasOpen, setWasOpen] = useState(false)
  const [phoneSignal, setPhoneSignal] = useState<{ count: number; type: string | null; numbers: number[] }>({ count: 0, type: null, numbers: [] })
  const [boardSignal, setBoardSignal] = useState(0)
  const [touched, setTouched] = useState(false)
  const compact = useMediaQuery('(max-width: 899px)')

  const { view, takeover, select, touch, react, setEvidenceOpen, dismissTakeover } = useDisplayView()

  const state = useQuery({
    queryKey: ['investigation', investigationId],
    enabled: hasSeat,
    retry: false,
    queryFn: () => api.findInvestigation(investigationId),
  })
  const caseId = state.data?.caseId
  const characters = useQuery({
    queryKey: ['characters', caseId, investigationId],
    enabled: Boolean(caseId),
    refetchInterval: SIGNED_URL_REFRESH_MS,
    queryFn: () => api.searchCharacters(caseId as string, investigationId),
  })
  const board = useQuery({
    queryKey: ['board', investigationId],
    enabled: hasSeat,
    queryFn: () => api.searchBoard(investigationId),
  })
  const members = useQuery({
    queryKey: ['members', investigationId],
    enabled: hasSeat,
    queryFn: () => api.searchMembers(investigationId),
  })

  const onEvent = useCallback(
    (event: StreamEvent) => {
      if (TERMINAL_EVENTS.has(event.type)) setTerminal(event.type === 'investigation.canceled' ? 'canceled' : 'ended')
      // A replayed event refreshed state already: no view change, no sound, no animation.
      if (event.replayed) return
      react(event)
      const cue = cueFor(event.type)
      if (cue) sound.play(cue)
      if (event.type.startsWith('phone.')) setPhoneSignal((s) => ({ count: s.count + 1, type: event.type, numbers: typeof event.payload.number === 'number' ? [...s.numbers.slice(-19), event.payload.number] : s.numbers }))
      if (event.type.startsWith('board.')) setBoardSignal((n) => n + 1)
    },
    [react],
  )
  const stream = useInvestigationStream(investigationId, hasSeat, onEvent)
  if (stream === 'open' && !wasOpen) setWasOpen(true)

  // Intentional controller input (remote, keyboard, click or tap) holds takeovers back for a moment. Moving
  // the mouse does not count. `1` and `2` pick a view from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      touch()
      setTouched(true)
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      const index = ['1', '2'].indexOf(e.key)
      if (index >= 0 && index < VIEWS.length) select(VIEWS[index])
    }
    const onPointer = () => {
      touch()
      setTouched(true)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [touch, select])

  // With the sound question answered, focus rests on the view switcher so the d-pad works straight away.
  useEffect(() => {
    if (!gate) document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
  }, [gate])

  const columns = useMemo(() => buildColumns(characters.data ?? [], board.data), [characters.data, board.data])
  const detectives = members.data?.filter((m) => m.role === 'LEAD' || m.role === 'DETECTIVE').length

  if (!hasSeat) return <Navigate to="/display/join" replace />

  const again = (
    <Link className="btn btn--primary" to="/display/join" onClick={() => seatStore.remove(investigationId)}>
      {t('display.gone.again')}
    </Link>
  )

  const unauthorized = state.error instanceof ApiError && state.error.status === 401
  const replaced = stream === 'closed' && terminal === null && wasOpen
  if (replaced) {
    return (
      <StatusPanel tone="empty" title={t('display.replaced.title')} text={t('display.replaced.text')}>
        {again}
      </StatusPanel>
    )
  }
  if (terminal === 'canceled' || unauthorized) {
    return (
      <StatusPanel tone="empty" title={t('display.gone.title')} text={t('display.gone.text')}>
        {again}
      </StatusPanel>
    )
  }
  if (state.isError && !state.data) {
    return (
      <StatusPanel
        tone="error"
        title={t('desk.loadFailed')}
        actions={[{ label: t('common.retry'), onClick: () => void state.refetch() }]}
      >
        {again}
      </StatusPanel>
    )
  }

  const data = state.data
  const stage = data?.currentStage
  const finished = data?.status === 'FINISHED' || terminal === 'ended'
  const exhausted = data?.accusationAttemptsLeft === 0
  const endTitle = t(exhausted ? 'display.end.exhaustedTitle' : 'display.end.solvedTitle')
  const closing = finished ? { text: t(exhausted ? 'display.end.exhaustedText' : 'display.end.solvedText') } : undefined
  const boardStatus = board.isError || characters.isError ? 'error' : board.isSuccess && characters.isSuccess ? 'ready' : 'loading'
  const retryBoard = () => {
    void board.refetch()
    void characters.refetch()
  }

  const panel = (id: ViewId) => `view-panel-${id}`

  return (
    <div className="display">
      {gate && <SoundGate onDone={() => setGate(false)} />}
      <a className="skip-link" href="#main">
        {t('common.skipToContent')}
      </a>
      <StageBand
        stage={stage}
        stageFailed={state.isError}
        stream={stream}
        detectives={detectives}
        closing={closing}
        nav={closing ? undefined : <ViewNav view={view} onSelect={select} legend={!touched} />}
      />

      <div className="display__body">
        <main className="display__main" id="main">
          <section
            className="display__panel"
            role={closing ? 'region' : 'tabpanel'}
            id={closing ? undefined : panel(view)}
            aria-labelledby={closing ? undefined : `view-tab-${view}`}
            aria-label={closing ? endTitle : undefined}
          >
            {(closing || view === 'board') && (
              <Desk
                columns={columns}
                general={board.data?.generalNotes ?? []}
                compact={compact}
                status={boardStatus}
                liveSignal={boardSignal}
                onRetry={retryBoard}
              />
            )}
            {!closing && view === 'evidences' && stage && (
              <div className="display__evidences" tabIndex={0} onScroll={touch}>
                <EvidenceGallery investigationId={investigationId} currentStage={stage.number} onOpenChange={setEvidenceOpen} />
              </div>
            )}
            {closing && (
              <div className="display__end" role="status">
                <p className="stamp">{endTitle}</p>
              </div>
            )}
            {!closing && takeover && <Takeover kind={takeover} state={data} onDismiss={dismissTakeover} />}
          </section>
        </main>
        <aside className="display__dock">
          <PhoneDevice
            investigationId={investigationId}
            characters={characters.data ?? []}
            signal={phoneSignal}
            suspended={takeover !== null && !closing}
            compact={compact}
          />
        </aside>
      </div>
    </div>
  )
}
