import { useState } from 'react'
import { parseCaseBody, type CaseBody } from './caseModel'

type Props = {
  value: CaseBody | undefined
  /** Called with every valid body typed here. */
  onApply: (body: CaseBody) => void
  readOnly?: boolean
  actionLabel?: string
  onSample?: () => void
}

/** Two-way JSON view: what is typed applies as soon as it parses, and an invalid text never touches the form. */
export function JsonPanel({ value, onApply, readOnly, actionLabel, onSample }: Props) {
  const serialized = value ? JSON.stringify(value, null, 2) : ''
  const [typed, setTyped] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<CaseBody | null>(null)
  const immediate = !actionLabel

  const change = (text: string) => {
    setTyped(text)
    const parsed = parseCaseBody(text)
    if (!parsed.ok) {
      setError(parsed.error)
      setPending(null)
      return
    }
    setError(null)
    if (immediate) onApply(parsed.body)
    else setPending(parsed.body)
  }

  return (
    <div className="adm-stack">
      <div className="adm-field">
        <label className="adm-label" htmlFor="adm-json">
          Request body of POST /v1/api/catalogue/cases
        </label>
        <textarea
          id="adm-json"
          className="adm-json"
          spellCheck={false}
          readOnly={readOnly}
          value={typed ?? serialized}
          placeholder={'{\n  "title": "…"\n}'}
          aria-invalid={error ? true : undefined}
          onChange={(e) => change(e.target.value)}
          onBlur={() => {
            if (!error && immediate) setTyped(null)
          }}
        />
        {error ? (
          <span className="adm-hint adm-hint--bad" role="alert">
            Not valid yet: {error}. The form keeps its last good values.
          </span>
        ) : (
          <span className="adm-hint">{readOnly ? 'A saved case cannot be edited: the API has no update. Clone it to change it.' : immediate ? 'Typing here updates the form, and the form updates this.' : 'The API cannot return a stored case. Paste its body to get its document targets.'}</span>
        )}
      </div>
      <div className="adm-actions">
        {actionLabel ? (
          <button type="button" className="adm-btn adm-btn--primary" disabled={!pending} onClick={() => pending && (onApply(pending), setTyped(null), setPending(null))}>
            {actionLabel}
          </button>
        ) : null}
        {onSample ? (
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => (setTyped(null), setError(null), onSample())}>
            Load sample
          </button>
        ) : null}
      </div>
    </div>
  )
}
