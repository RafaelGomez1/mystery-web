import type { ReactNode, RefObject } from 'react'
import '../styles/teletype.css'

export type TeletypeLine = {
  id: string
  /** `head` prints in red ink, `rule` is a ruled line, `red` prints its value in red ink. */
  kind?: 'head' | 'rule' | 'red'
  label?: string
  value?: string
  /** Names the place on the page the value flies to. */
  flyTo?: string
}

type Props = {
  ref: RefObject<HTMLDivElement | null>
  lines: TeletypeLine[]
  /** The maker's name on the platen. */
  brand: string
  /** What the page announces (a `role="status"` line): the teletype itself is decorative. */
  children?: ReactNode
}

/**
 * Central's teleprinter over the whole screen: a desk, the machine with its message on file paper, and a layer for
 * the values in flight. Every line is drawn up front and hidden; the choreography prints them.
 */
export function Teletype({ ref, lines, brand, children }: Props) {
  return (
    <div ref={ref} className="teletype">
      <div className="teletype__desk" />
      <div className="teletype__machine" aria-hidden="true">
        <div className="teletype__window">
          <div className="teletype__sheet">
            {lines.map((line) =>
              line.kind === 'rule' ? (
                <p key={line.id} data-line={line.id} className="teletype__line teletype__line--rule" />
              ) : (
                <p key={line.id} data-line={line.id} className={`teletype__line${line.kind ? ` teletype__line--${line.kind}` : ''}`}>
                  <span>{line.label}</span>
                  {line.value !== undefined && (
                    <span className="teletype__value" data-key={line.flyTo}>
                      {line.value}
                    </span>
                  )}
                </p>
              ),
            )}
          </div>
        </div>
        <div className="teletype__platen">
          <span>{brand}</span>
        </div>
      </div>
      <div className="teletype__layer" aria-hidden="true" />
      {children}
    </div>
  )
}
