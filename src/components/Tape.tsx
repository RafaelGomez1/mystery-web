import type { CSSProperties, ReactNode, Ref } from 'react'

/** Enough repeats to run past both edges of the widest wall. */
const REPEATS = 14

type Props = {
  /** Printed along the tape, again and again. Ignored when `children` is given. */
  text?: string
  /** One message set on the tape instead of the repeated print (the wide accusation strip, the Detective strip). */
  children?: ReactNode
  className?: string
  style?: CSSProperties
  ref?: Ref<HTMLDivElement>
}

/**
 * Barrier tape: a desk object, yellow with black edge bands and black print. Always decorative: whatever it says
 * is announced by its owner's status region, so it is hidden from assistive tech.
 */
export function Tape({ text, children, className, style, ref }: Props) {
  return (
    <div ref={ref} className={`tape${className ? ` ${className}` : ''}`} style={style} aria-hidden="true">
      {children ?? (
        <div className="tape__track">
          {Array.from({ length: REPEATS }, (_, i) => (
            <span key={i}>{text}</span>
          ))}
        </div>
      )}
    </div>
  )
}
