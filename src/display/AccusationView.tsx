import { useTranslation } from 'react-i18next'
import { AccusationGrid, type GridOutcome } from '../accusation/AccusationGrid'
import { AttemptPips } from '../accusation/AttemptPips'
import { characterById } from '../accusation/accusationModel'
import type { Character } from '../api/client'
import { Tape } from '../components/Tape'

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
  /** The culprit could not be read after the attempts ran out. */
  culpritFailed?: boolean
  /** Tape left on the board's edges while the accusation is on: `fresh` slides it in (it was just taped off live). */
  tape?: 'still' | 'fresh'
  onRetry: () => void
}

/**
 * The wall during the accusation: the suspects pinned in a grid, the attempts left, and the verdict of each
 * accusation stamped on the board itself. The Lead is the only one who can accuse; this view only mirrors.
 */
export function AccusationView({ characters, status, accused, freshId, attemptsLeft, outcome, culpritId, walkthrough, culpritFailed, tape, onRetry }: Props) {
  const { t } = useTranslation()
  const taped = tape && !outcome
  const edge = (side: 'top' | 'bottom') => (
    <div className={`acc__tape acc__tape--${side}${tape === 'fresh' ? ' is-fresh' : ''}`}>
      <Tape text={t('display.moment.tapeScene')} />
    </div>
  )
  const culprit = characterById(characters, culpritId)
  const last = characterById(characters, accused.at(-1))
  const announce =
    outcome === 'solved' && culprit
      ? t('accusation.announceSolved', { name: culprit.name })
      : outcome === 'exhausted'
        ? t('accusation.announceUnsolved')
        : freshId && last
          ? t('accusation.announceWrong', { name: last.name })
          : ''

  return (
    <div className={`acc${outcome ? ' is-end' : ''}`} tabIndex={0} data-view-entry>
      {taped && edge('top')}
      <div className="acc__head">
        {outcome ? (
          <p className={`stamp acc__verdict${outcome === 'exhausted' ? ' acc__verdict--muted' : ''}`}>
            {t(outcome === 'solved' ? 'accusation.solved' : 'accusation.unsolved')}
          </p>
        ) : (
          <AttemptPips left={attemptsLeft} />
        )}
      </div>
      <AccusationGrid
        scale="wall"
        fit={!outcome}
        characters={characters}
        status={status}
        accused={accused}
        freshId={freshId}
        culpritId={culpritId}
        outcome={culpritId ? outcome : null}
      />
      {status === 'error' && (
        <p className="acc-note" role="alert">
          {t('desk.loadFailed')}{' '}
          <button type="button" className="btn btn--secondary" onClick={onRetry}>
            {t('common.retry')}
          </button>
        </p>
      )}
      {culpritFailed && (
        <p className="acc-note" role="alert">
          {t('accusation.culpritFailed')}{' '}
          <button type="button" className="btn btn--secondary" onClick={onRetry}>
            {t('accusation.culpritRetry')}
          </button>
        </p>
      )}
      {outcome && walkthrough && (
        <section className="acc__walk" aria-labelledby="acc-how">
          <h2 className="acc__how" id="acc-how">
            {t('accusation.how')}
          </h2>
          <p>{walkthrough}</p>
        </section>
      )}
      {taped && edge('bottom')}
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>
    </div>
  )
}
