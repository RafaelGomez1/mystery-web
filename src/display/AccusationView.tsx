import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AccusationGrid, type GridOutcome } from '../accusation/AccusationGrid'
import { AttemptPips } from '../accusation/AttemptPips'
import { characterById } from '../accusation/accusationModel'
import type { Character } from '../api/client'
import { loadCell } from '../components/cellDoor'
import { Tape } from '../components/Tape'
import '../styles/finale.css'
import { FinaleBoard } from './FinaleBoard'

/** The end board's cell door is loaded once the suspects are up and the tape is gone. */
const CELL_AFTER_MS = 4000

type Props = {
  characters: readonly Character[]
  status: 'loading' | 'ready' | 'error'
  accused: readonly string[]
  freshId?: string
  attemptsLeft: number
  /** Set once the case has ended. */
  outcome: GridOutcome
  /** Known for a solved case (the event) and, once read, for an exhausted one. */
  culpritId?: string
  walkthrough?: string
  /** The culprit is still being read. */
  culpritLoading?: boolean
  /** The culprit could not be read. */
  culpritFailed?: boolean
  /** The finale still covers the end board, or lights only the print. */
  arriving?: boolean
  /** The end was seen live: the report reads itself out. */
  live?: boolean
  /** Tape left on the board's edges while the accusation is on: `fresh` slides it in (it was just taped off live). */
  tape?: 'still' | 'fresh'
  onRetry: () => void
}

/**
 * The wall during the accusation: the suspects pinned in a grid, the attempts left, and the verdict of each
 * accusation stamped on the board itself. The Lead is the only one who can accuse; this view only mirrors. Once the
 * case has ended it becomes the end board: the culprit's print and the "Sentencia" report.
 */
export function AccusationView(props: Props) {
  const { characters, outcome, culpritId, accused } = props
  const { t } = useTranslation()
  if (!outcome) return <AccusationLive {...props} />
  const culprit = characterById(characters, culpritId)
  const wrong = accused.filter((id) => id !== culpritId).map((id) => characterById(characters, id)?.name ?? '').filter(Boolean)
  const announce = culprit
    ? t(outcome === 'solved' ? 'finale.announceSolved' : 'finale.announceUnsolved', { name: culprit.name })
    : t('finale.announceUnknown')
  return (
    <div className={`acc is-end is-final is-${outcome}`}>
      <FinaleBoard
        kind={outcome}
        culprit={culprit}
        accused={wrong}
        walkthrough={props.walkthrough}
        loading={Boolean(props.culpritLoading)}
        failed={Boolean(props.culpritFailed)}
        onRetry={props.onRetry}
        arriving={Boolean(props.arriving)}
        live={Boolean(props.live)}
      />
      {!props.arriving && (
        <div className="sr-only" role="status" aria-live="polite">
          {announce}
        </div>
      )}
    </div>
  )
}

function AccusationLive({ characters, status, accused, freshId, attemptsLeft, tape, onRetry }: Props) {
  const { t } = useTranslation()
  const taped = Boolean(tape)
  // The end board's cell door, ready before the last accusation lands (the finale waits for it if not).
  useEffect(() => {
    const timer = setTimeout(() => void loadCell(), CELL_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])
  const edge = (side: 'top' | 'bottom') => (
    <div className={`acc__tape acc__tape--${side}${tape === 'fresh' ? ' is-fresh' : ''}`}>
      <Tape text={t('display.moment.tapeScene')} />
    </div>
  )
  const last = characterById(characters, accused.at(-1))
  const announce = freshId && last ? t('accusation.announceWrong', { name: last.name }) : ''

  return (
    <div className="acc" tabIndex={0}>
      {taped && edge('top')}
      <div className="acc__head">
        <AttemptPips left={attemptsLeft} />
      </div>
      <AccusationGrid scale="wall" fit characters={characters} status={status} accused={accused} freshId={freshId} />
      {status === 'error' && (
        <p className="acc-note" role="alert">
          {t('desk.loadFailed')}{' '}
          <button type="button" className="btn btn--secondary" onClick={onRetry}>
            {t('common.retry')}
          </button>
        </p>
      )}
      {taped && edge('bottom')}
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>
    </div>
  )
}
