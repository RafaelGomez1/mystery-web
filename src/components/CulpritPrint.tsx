import type { CSSProperties, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import type { FinaleKind } from '../accusation/finaleModel'
import { PolaroidName, Tack } from './Polaroid'
import '../styles/finale.css'

type Props = {
  /** `closed` when the screen cannot tell how it ended (a detective after a refresh): the brass stamp, no story. */
  kind: FinaleKind | 'closed'
  /** Unknown when the culprit could not be read: the print stays blank. */
  name?: string
  imageUrl?: string
  className?: string
  style?: CSSProperties
  ref?: Ref<HTMLElement>
}

/**
 * The culprit's print at the end of the case, stamped "Culpable": brass when the room named them, worn stamp ink when
 * the attempts ran out. The same object on the wall and on the phones. Decorative: the name is said around it.
 */
export function CulpritPrint({ kind, name, imageUrl, className = '', style, ref }: Props) {
  const { t } = useTranslation()
  return (
    <figure ref={ref} className={`polaroid finale-print finale-print--${kind} ${className}`.trim()} style={style} aria-hidden="true">
      <span className="polaroid__photo">{imageUrl && <img src={imageUrl} alt="" width={200} height={200} />}</span>
      <PolaroidName className="polaroid__name" name={name ?? t('finale.unknown')} />
      <Tack />
      <span className="finale-stamp">{t('finale.stamp')}</span>
    </figure>
  )
}
