import { Ink as Today } from '../../../../../src/display/Ink'
import { now } from './look'

/** The note's words while they change: whole words instead of one element per letter. */
export function Ink(props) {
  const { text, mode, spoken = text } = props
  if (mode === 'plain' || now.look.texto === 'hoy') return <Today {...props} />
  return (
    <>
      <span className={`dk-ink dk-ink--${mode}`} aria-hidden="true">
        {text.split(' ').map((word, i) => <span key={i}>{i > 0 && ' '}<span className="dk-w">{word}</span></span>)}
      </span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}
