import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { accusedIds, attemptsLeftOf, characterById, verdictFor, type Verdict } from '../accusation/accusationModel'
import { FINALE_READY_MS, type FinaleKind } from '../accusation/finaleModel'
import { useCulprit } from '../accusation/useCulprit'
import { ApiError, challengeStage, isIntroStage, type CurrentStage, type InvestigationState } from '../api/client'
import { EvidenceGallery } from '../components/EvidenceGallery'
import { StatusPanel } from '../components/StatusPanel'
import { SIGNED_URL_REFRESH_MS } from '../config'
import { TERMINAL_EVENTS, useInvestigationStream, type StreamEvent } from '../live/useInvestigationStream'
import { seatStore } from '../seat/seatStore'
import '../styles/display.css'
import { AccusationView } from './AccusationView'
import { arrival } from './arrival'
import { ArrivalMoment } from './ArrivalMoment'
import { ClosedTicket } from './ClosedTicket'
import { Desk } from './Desk'
import { buildColumns, homeView, viewForKey, viewsFor, type ViewId } from './displayModel'
import { FinaleMoment } from './FinaleMoment'
import { IntroFilm } from './IntroFilm'
import { IntroWaiting } from './IntroRoom'
import { LeaveCase } from './LeaveCase'
import { PhoneDevice } from './PhoneDevice'
import { focusView, useRemote } from './remote'
import { SoundGate } from './SoundGate'
import { cueFor, sound } from './sound'
import { StageBand } from './StageBand'
import { TapeMoment } from './TapeMoment'
import { useBackGuard } from './useBackGuard'
import { useDisplayView } from './useDisplayView'
import { useHintLog } from './useHintLog'
import { useMediaQuery } from './useMediaQuery'
import { useWallRoot } from './useWallRoot'
import { ViewNav } from './ViewNav'
import { boardQuery, charactersQuery, decodePhotos, investigationQuery, membersQuery, photosOf } from './wallQueries'

/** A phone event never gets ahead of the stage change it follows, but never waits longer than this for it. */
export const STAGE_SETTLE_MS = 1500

/** The dead-end panels have one way on: a remote starts on it. */
const focusOnMount = (el: HTMLElement | null) => el?.focus()

export default function DisplayLive() {
  const { t } = useTranslation()
  useWallRoot()
  // Before the remote, to see a TV's Back as it arrives.
  useBackGuard()
  useRemote()
  const { investigationId = '' } = useParams()
  const navigate = useNavigate()
  const seat = seatStore.get(investigationId, 'DISPLAY')
  const hasSeat = seat?.role === 'DISPLAY'

  const queryClient = useQueryClient()
  // The refetch of a stage unlock still in flight: phone events that follow it wait for it.
  const stageSettling = useRef<Promise<unknown> | null>(null)
  const [gate, setGate] = useState(true)
  const [terminal, setTerminal] = useState<'ended' | 'canceled' | null>(null)
  const [wasOpen, setWasOpen] = useState(false)
  const [phoneSignal, setPhoneSignal] = useState<{ count: number; type: string | null; numbers: number[] }>({ count: 0, type: null, numbers: [] })
  const [boardSignal, setBoardSignal] = useState(0)
  const [touched, setTouched] = useState(false)
  // Bumped for each view picked with a number key: focus goes into it, wherever it was.
  const [picked, setPicked] = useState(0)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [startedSignal, setStartedSignal] = useState(false)
  const [hintSignal, setHintSignal] = useState(0)
  const [cardOpen, setCardOpen] = useState(false)
  const [liveWrong, setLiveWrong] = useState<string[]>([])
  // The stage the wall showed when an unlock came in: its tape moment waits for the next one to be read.
  const [unlockFrom, setUnlockFrom] = useState<string | undefined>(undefined)
  // The accusation was taped off live (not found on a refresh): the edge tape slides in instead of just being there.
  const [tapedLive, setTapedLive] = useState(false)
  // The stage the wall keeps showing from the unlock event until the tape of its moment is across it.
  const [heldStage, setHeldStage] = useState<CurrentStage | undefined>(undefined)
  // The end of the case seen live: `wait` for who did it, `play` the title card over the grid, `land` with the end
  // board behind it and only the cell lit, `lit` once the room comes up. Null once it is over, or after a refresh (the end board is simply there).
  const [finale, setFinale] = useState<{ kind: FinaleKind; phase: 'wait' | 'play' | 'land' | 'lit'; at: number } | null>(null)
  const [finaleLive, setFinaleLive] = useState(false)
  const compact = useMediaQuery('(max-width: 899px)')
  // Straight in from an accepted code (not a refresh): the teletype arrival covers the wall's first reads.
  const [arriving, setArriving] = useState(arrival.peek)
  useEffect(() => arrival.clear(), [])
  // A refresh skips the code screen; and whatever failed there is asked for again.
  useEffect(() => {
    if (hasSeat) sound.preload()
  }, [hasSeat])

  const state = useQuery({
    ...investigationQuery(investigationId),
    enabled: hasSeat,
  })
  const caseId = state.data?.caseId
  // La escena inicial: until it ends the wall is not there, only the waiting room or the film.
  const introStage = isIntroStage(state.data?.currentStage) ? state.data.currentStage : undefined
  const started = Boolean(state.data?.accusationStartedAt) || startedSignal
  const views = viewsFor(started)
  const { shown, uncover, moment, momentPending, whenCalm, select, touch, react, setEvidenceOpen, endMoment } = useDisplayView(homeView(started))
  const hints = useHintLog(challengeStage(state.data?.currentStage))
  const characters = useQuery({
    ...charactersQuery(caseId ?? '', investigationId),
    enabled: Boolean(caseId),
    refetchInterval: SIGNED_URL_REFRESH_MS,
  })
  const board = useQuery({
    ...boardQuery(investigationId),
    enabled: hasSeat,
  })
  const members = useQuery({
    ...membersQuery(investigationId),
    enabled: hasSeat,
  })
  // The arrival prints once the photos behind it are decoded: a TV cannot do both smoothly.
  const [photosReady, setPhotosReady] = useState(false)
  useEffect(() => {
    if (!arriving || !characters.data) return
    let current = true
    void decodePhotos(photosOf(characters.data)).then(() => {
      if (current) setPhotosReady(true)
    })
    return () => {
      current = false
    }
  }, [arriving, characters.data])

  const onEvent = useCallback(
    (event: StreamEvent) => {
      if (TERMINAL_EVENTS.has(event.type)) setTerminal(event.type === 'investigation.canceled' ? 'canceled' : 'ended')
      // Any accusation event proves the phase is on, even if the start event was missed.
      if (event.type.startsWith('accusation.') && !event.replayed) setStartedSignal(true)
      const next = verdictFor(event)
      if (next) {
        setVerdict(next)
        if (next.kind !== 'solved') setLiveWrong((ids) => (ids.includes(next.characterId) ? ids : [...ids, next.characterId]))
      }
      // A replayed event refreshed state already: no view change, no sound, no animation.
      if (event.replayed) return
      if (event.type === 'stage.hintRevealed') setHintSignal((n) => n + 1)
      if (event.type === 'stage.unlocked') {
        const before = challengeStage(queryClient.getQueryData<InvestigationState>(['investigation', investigationId])?.currentStage)
        setUnlockFrom(before?.id)
        setHeldStage(before)
      }
      if (event.type === 'accusation.started') setTapedLive(true)
      if (event.type === 'accusation.succeeded' || event.type === 'accusation.attemptsExhausted') {
        setFinale({ kind: event.type === 'accusation.succeeded' ? 'solved' : 'exhausted', phase: 'wait', at: Date.now() })
        setFinaleLive(true)
      }
      react(event)
      if (event.type === 'stage.unlocked') {
        const settling = Promise.race([
          queryClient.refetchQueries({ queryKey: ['investigation', investigationId] }, { cancelRefetch: false }),
          new Promise((resolve) => setTimeout(resolve, STAGE_SETTLE_MS)),
        ]).finally(() => {
          if (stageSettling.current === settling) stageSettling.current = null
        })
        stageSettling.current = settling
      }
      const cue = cueFor(event.type)
      const phone = () => {
        // The tone waits for the tape moments too; the phone itself holds what arrived until they are over.
        if (cue) whenCalm(() => sound.play(cue))
        setPhoneSignal((s) => ({ count: s.count + 1, type: event.type, numbers: typeof event.payload.number === 'number' ? [...s.numbers.slice(-19), event.payload.number] : s.numbers }))
      }
      // A hint is a text from the Comisario: its tone waits for the tape moments like a phone message's does.
      if (event.type === 'stage.hintRevealed') {
        if (cue) whenCalm(() => sound.play(cue))
      } else if (event.type.startsWith('phone.')) {
        // The new stage's calls and messages come after the stage change on screen, not before it.
        if (stageSettling.current) void stageSettling.current.then(phone)
        else phone()
      } else if (cue) sound.play(cue)
      if (event.type.startsWith('board.')) setBoardSignal((n) => n + 1)
    },
    [react, whenCalm, queryClient, investigationId],
  )
  const reveal = useCallback(() => {
    setHeldStage(undefined)
    uncover()
  }, [uncover])
  const stream = useInvestigationStream(investigationId, 'DISPLAY', hasSeat, onEvent)
  if (stream === 'open' && !wasOpen) setWasOpen(true)

  // Intentional controller input (remote, keyboard, click or tap) holds the wall's reactions back for a moment. Moving
  // the mouse does not count. `1`, `2` and `4` pick a view from anywhere (`3` is the phone's).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      touch()
      setTouched(true)
      if (introStage) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      const next = viewForKey(e.key, views)
      if (!next) return
      select(next)
      setPicked((n) => n + 1)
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
  }, [touch, select, views, introStage])

  // Whatever still covers the wall (a character at full size, the sound question) keeps focus.
  useEffect(() => {
    if (picked > 0 && !document.querySelector('dialog[open], [aria-modal="true"]')) return focusView()
  }, [picked])

  // With the sound question answered, focus rests on the view switcher so the d-pad works straight away.
  useEffect(() => {
    if (!gate) document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
  }, [gate])

  const culprit = useCulprit('DISPLAY', investigationId, hasSeat && (state.data?.status === 'FINISHED' || terminal === 'ended'))
  // The moment waits for who did it and their portrait, after the last "Inocente" has landed; past a few seconds the
  // board is shown without it.
  const finaleReady = Boolean(culprit.data && characterById(characters.data ?? [], culprit.data.culprit.id))
  const waiting = finale?.phase === 'wait' ? finale : null
  useEffect(() => {
    if (!waiting) return
    const settle = waiting.kind === 'exhausted' ? 1300 : 250
    const elapsed = Date.now() - waiting.at
    const go = (phase: 'play' | null) => setFinale((f) => (f === waiting ? (phase ? { ...f, phase } : null) : f))
    const timer = finaleReady ? setTimeout(() => go('play'), Math.max(0, settle - elapsed)) : setTimeout(() => go(null), Math.max(0, FINALE_READY_MS - elapsed))
    return () => clearTimeout(timer)
  }, [waiting, finaleReady])
  const columns = useMemo(() => buildColumns(characters.data ?? [], board.data), [characters.data, board.data])
  const detectives = members.data?.filter((m) => m.role === 'LEAD' || m.role === 'DETECTIVE').length

  if (!hasSeat) return <Navigate to="/display/join" replace />

  const again = (
    <Link ref={focusOnMount} className="btn btn--primary" to="/display/join" onClick={() => seatStore.remove(investigationId, 'DISPLAY')}>
      {t('display.gone.again')}
    </Link>
  )

  const data = state.data
  // With the end on the wall, the seat running out (15 minutes later) takes nothing away: what was read stays.
  const finished = data?.status === 'FINISHED' || Boolean(data && terminal === 'ended')
  const unauthorized = state.error instanceof ApiError && state.error.status === 401
  const replaced = stream === 'closed' && terminal === null && wasOpen && !finished
  if (replaced) {
    return (
      <ClosedTicket long title={t('display.replaced.title')} text={t('display.replaced.text')} stamp={t('display.replaced.stamp')}>
        {again}
      </ClosedTicket>
    )
  }
  if (terminal === 'canceled' || (unauthorized && !finished)) {
    return (
      <ClosedTicket title={t('display.gone.title')} text={t('display.gone.text')} stamp={t('display.gone.stamp')}>
        {again}
      </ClosedTicket>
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

  // Nothing else to wait for (the moment was skipped, or taken over by a hand-picked view): let go of the old stage.
  if (heldStage && !moment && !momentPending) setHeldStage(undefined)
  const liveStage = challengeStage(data?.currentStage)
  const stage = heldStage ?? liveStage
  const exhausted = verdict?.kind === 'exhausted' || data?.accusationAttemptsLeft === 0
  const outcome = finished ? (exhausted && verdict?.kind !== 'solved' ? 'exhausted' : 'solved') : null
  const accused = accusedIds([...(data?.accusedCharacters ?? []), ...liveWrong], verdict)
  const attemptsLeft = attemptsLeftOf(exhausted ? 0 : data?.accusationAttemptsLeft, accused)
  const culpritId = culprit.data?.culprit.id ?? (verdict?.kind === 'solved' ? verdict.characterId : undefined)
  // The ending is told on the accusation board once the accusation was on; a case closed before it keeps the closing stamp.
  const accusationEnd = Boolean(finished && (started || verdict))
  // The board shows the grid until the title card has covered it.
  const ending = finale?.phase === 'wait' || finale?.phase === 'play' ? null : outcome
  const activeView: ViewId = views.includes(shown) ? shown : 'board'
  const accusationShown = accusationEnd || (!finished && activeView === 'accusation')
  const endTitle = t(exhausted ? 'display.end.exhaustedTitle' : 'display.end.solvedTitle')
  const leave = () => {
    seatStore.remove(investigationId, 'DISPLAY')
    void navigate('/display/join', { replace: true })
  }
  // Offered once the title card and the cell door are over: the end of the case is not cut short.
  const closing = finished
    ? {
        text: t(exhausted ? 'display.end.exhaustedText' : 'display.end.solvedText'),
        action: finale === null && <LeaveCase covered={gate} solution={accusationEnd} onLeave={leave} />,
      }
    : undefined
  const boardRead = Boolean(board.data && characters.data)
  const boardStatus = finished && boardRead ? 'ready' : board.isError || characters.isError ? 'error' : boardRead ? 'ready' : 'loading'
  // Everything the arrival covers has been read (or has failed) and drawn.
  const wallReady = boardStatus !== 'loading' && !members.isPending && (photosReady || characters.isError)
  const retryBoard = () => {
    void board.refetch()
    void characters.refetch()
  }

  if (introStage) {
    return (
      <div className="display display--intro">
        {gate && <SoundGate onDone={() => setGate(false)} />}
        {introStage.phase === 'STARTED' ? (
          <IntroFilm investigationId={investigationId} stream={stream} covered={gate || arriving} />
        ) : (
          <IntroWaiting title={introStage.title} members={members.data} stream={stream} covered={gate || arriving} />
        )}
        {arriving && <ArrivalMoment held={gate} ready={wallReady} detectives={detectives} onDone={() => setArriving(false)} />}
      </div>
    )
  }

  const panel = (id: ViewId) => `view-panel-${id}`

  return (
    <div className={`display${finale?.phase === 'land' ? ' is-finale' : ''}`}>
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
      />

      <div className="display__body" data-view={closing ? 'end' : activeView}>
        <main className="display__main" id="main">
          {!closing && <ViewNav views={views} view={activeView} onSelect={select} legend={!touched} />}
          <section
            className="display__panel"
            role={closing ? 'region' : 'tabpanel'}
            id={closing ? undefined : panel(activeView)}
            aria-labelledby={closing ? undefined : `view-tab-${activeView}`}
            aria-label={closing ? endTitle : undefined}
          >
            {((closing && !accusationEnd) || (!closing && activeView === 'board')) && (
              <Desk
                columns={columns}
                general={board.data?.generalNotes ?? []}
                compact={compact}
                finished={finished}
                status={boardStatus}
                liveSignal={boardSignal}
                onRetry={retryBoard}
                onFocusChange={setCardOpen}
              />
            )}
            {!closing && activeView === 'evidences' && stage && (
              <div className="display__evidences" tabIndex={0} onScroll={touch}>
                <EvidenceGallery investigationId={investigationId} role="DISPLAY" currentStage={stage.number} onOpenChange={setEvidenceOpen} />
              </div>
            )}
            {accusationShown && (
              <AccusationView
                characters={characters.data ?? []}
                status={characters.isError ? 'error' : characters.isSuccess ? 'ready' : 'loading'}
                accused={accused}
                freshId={verdict?.fresh && verdict.kind !== 'solved' ? verdict.characterId : undefined}
                attemptsLeft={attemptsLeft}
                outcome={ending}
                culpritId={culpritId}
                walkthrough={culprit.data?.walkthrough}
                culpritLoading={culprit.isPending && !finale}
                culpritFailed={culprit.isError}
                arriving={finale?.phase === 'land'}
                live={finaleLive}
                tape={tapedLive ? 'fresh' : 'still'}
                onRetry={() => void (culprit.isError ? culprit.refetch() : characters.refetch())}
              />
            )}
            {closing && !accusationEnd && (
              <div className="display__end" role="status">
                <p className="stamp">{endTitle}</p>
              </div>
            )}
          </section>
        </main>
        <aside className="display__dock">
          <PhoneDevice
            investigationId={investigationId}
            characters={characters.data ?? []}
            signal={phoneSignal}
            hints={hints}
            hintSignal={hintSignal}
            suspended={((moment !== null || momentPending) && !closing) || finale !== null || cardOpen || arriving}
            compact={compact}
            views={views}
          />
        </aside>
      </div>
      {finale && finale.phase !== 'wait' && culprit.data && (
        <FinaleMoment
          kind={finale.kind}
          culprit={characterById(characters.data ?? [], culprit.data.culprit.id) ?? culprit.data.culprit}
          onSwap={() => setFinale((f) => (f ? { ...f, phase: 'land' } : f))}
          onLit={() => setFinale((f) => (f ? { ...f, phase: 'lit' } : f))}
          onDone={() => setFinale(null)}
        />
      )}
      {arriving && !closing && <ArrivalMoment held={gate} ready={wallReady} stage={liveStage} detectives={detectives} onDone={() => setArriving(false)} />}
      {!closing && moment && !arriving && (
        <TapeMoment
          key={moment.id}
          kind={moment.kind}
          stage={moment.kind === 'unlock' ? liveStage : stage}
          fromStageId={unlockFrom}
          attemptsLeft={attemptsLeft}
          onReveal={reveal}
          onDone={endMoment}
        />
      )}
    </div>
  )
}
