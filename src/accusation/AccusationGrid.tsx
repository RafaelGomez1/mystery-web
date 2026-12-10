import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { Character } from '../api/client'
import { PolaroidName, Tack } from '../components/Polaroid'
import '../styles/accusation.css'
import { columnsFor, fitColumnsFor } from './accusationModel'

export type GridOutcome = 'solved' | 'exhausted' | null

type Props = {
  characters: readonly Character[]
  /** Wrongly accused: greyed out under an INOCENTE stamp, not selectable. */
  accused: readonly string[]
  /** The one accused a moment ago: its stamp animates. Anything else is already there when the view opens. */
  freshId?: string
  /** The culprit, once the case has ended. */
  culpritId?: string
  outcome?: GridOutcome
  /** Input mode (Lead). Without `onPick` the grid is a mirror and nothing in it can be pressed. */
  picked?: string
  onPick?: (id: string) => void
  disabled?: boolean
  /** Already sent and waiting for the verdict: not selectable, but not stamped either (it may be the culprit). */
  locked?: readonly string[]
  status?: 'loading' | 'ready' | 'error'
  /** Wall scale (Display) or a tablet/phone panel (Lead). */
  scale: 'wall' | 'lead'
  /** Size the cards from the space the grid is given, so every suspect is on screen without scrolling. */
  fit?: boolean
}

/**
 * The suspects as pinned polaroids. One component for both screens: the Display mirrors it, the Lead
 * picks from it. Every state is carried by greyscale, a stamp and the accessible name, never by motion alone.
 */
export function AccusationGrid({ characters, accused, freshId, culpritId, outcome = null, picked, onPick, disabled, locked = [], status = 'ready', scale, fit = false }: Props) {
  const { t } = useTranslation()
  const input = Boolean(onPick)

  if (status === 'loading' && characters.length === 0) {
    return (
      <p className="acc-note" role="status">
        {t('accusation.loading')}
      </p>
    )
  }

  const cols = fit ? fitColumnsFor(characters.length) : columnsFor(characters.length)
  const style = { '--acc-cols': cols, '--acc-rows': Math.ceil(characters.length / cols) || 1 } as CSSProperties

  const items = characters.map((c) => {
    const out = accused.includes(c.id)
    const culprit = Boolean(outcome) && c.id === culpritId
    const classes = [
      'polaroid',
      'acc-card',
      out ? 'is-accused' : '',
      out && c.id === freshId ? 'is-fresh' : '',
      culprit ? 'is-culprit' : '',
      outcome && !culprit ? 'is-dim' : '',
      picked === c.id ? 'is-picked' : '',
    ]
      .filter(Boolean)
      .join(' ')
    const name = culprit ? t('accusation.cardCulprit', { name: c.name }) : out ? t('accusation.cardInnocent', { name: c.name }) : c.name
    const face = (
      <>
        <span className="polaroid__photo acc-card__photo">
          <img src={c.imageUrl} alt="" width={200} height={200} />
          {out && <span className="acc-card__stamp">{t('accusation.innocent')}</span>}
          {culprit && <span className="acc-card__stamp acc-card__stamp--culprit">{t('accusation.culprit')}</span>}
        </span>
        <PolaroidName className="polaroid__name acc-card__name" name={c.name} hidden={!input} />
        <Tack />
      </>
    )
    return input ? (
      <li key={c.id}>
        <label className={classes}>
          <input
            type="radio"
            name="suspect"
            value={c.id}
            checked={picked === c.id}
            disabled={disabled || out || locked.includes(c.id)}
            aria-label={name}
            onChange={() => onPick?.(c.id)}
          />
          {face}
        </label>
      </li>
    ) : (
      <li key={c.id} className={classes} aria-label={name} data-character-id={c.id}>
        {face}
      </li>
    )
  })

  return (
    <ul className={`acc-grid acc-grid--${scale}${fit ? ' acc-grid--fit' : ''}${outcome ? ` is-${outcome}` : ''}`} style={style} aria-label={t('accusation.suspects')}>
      {items}
    </ul>
  )
}
