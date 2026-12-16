import { useTranslation } from 'react-i18next'
import type { FinaleKind } from '../accusation/finaleModel'
import { CELL } from './cellDoor'
import { PolaroidName, Tack } from './Polaroid'
import '../styles/finale.css'

type Props = {
  /** `closed` when the screen cannot tell how it ended (a detective after a refresh): the brass plate, no story. */
  kind: FinaleKind | 'closed'
  /** Unknown when the culprit could not be read: the print stays blank. */
  name?: string
  imageUrl?: string
}

/**
 * The culprit's print at the end of the case, behind a cell door: a brass "Culpable" plate when the room named them,
 * chipped enamel when the attempts ran out. The bars would cross the print's own name, so the door carries it on a
 * card. The same object on the wall and on the phones. Decorative: the name is said around it.
 */
export function CulpritPrint({ kind, name, imageUrl }: Props) {
  const { t } = useTranslation()
  return (
    <figure className={`polaroid finale-print finale-print--${kind}`} aria-hidden="true">
      <span className="polaroid__photo">{imageUrl && <img src={imageUrl} alt="" width={200} height={200} />}</span>
      <Tack />
      <span className="cell">
        <img className="cell__door" src={CELL.door} alt="" width={1360} height={1615} />
        {/* The word is engraved in the image: a new language needs its own plates. */}
        <img className="cell__plate" src={kind === 'exhausted' ? CELL.enamel : CELL.brass} alt={t('finale.stamp')} width={680} height={240} />
        <img className="cell__card" src={CELL.card} alt="" width={920} height={250} />
        <PolaroidName className="polaroid__name cell__name" name={name ?? t('finale.unknown')} />
      </span>
    </figure>
  )
}
