import { Check, Eye, EyeOff, Plug, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { normalizeBaseUrl } from './api'
import { Field } from './ui'
import { presetUrl, type Target, type TargetKind } from './storage'

type Props = {
  target: Target
  onTarget: (target: Target) => void
  token: string
  onToken: (token: string) => void
  scopes: string[]
  /** The token's `exp`, in ms, when it carries one. */
  expiresAt: number | null
  /** The moment the expiry is compared with (when the token was entered). */
  checkedAt: number
  reach: 'checking' | 'up' | 'down' | 'invalid'
  isLocal: boolean
}

const LAMP: Record<Props['reach'], string> = { checking: 'Checking…', up: 'Connected', down: 'Unreachable', invalid: 'Invalid URL' }
const EXPIRY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const REQUIRED = ['catalogue:create', 'catalogue:publish']

export function ConnectionBar({ target, onTarget, token, onToken, scopes, expiresAt, checkedAt, reach, isLocal }: Props) {
  const [shown, setShown] = useState(false)
  const [open, setOpen] = useState(false)
  const hasToken = token.trim() !== ''
  const kindLabel = target.kind === 'local' ? 'Local' : target.kind === 'prod' ? 'Prod' : 'Custom'

  return (
    <header className="adm-bar">
      <div className="adm-brand">
        <b>Kulprits</b>
        <span className="adm-label">Admin · Catalogue</span>
      </div>
      <button type="button" className={`adm-btn adm-btn--sm adm-conn-toggle${isLocal ? '' : ' is-alarm'}`} aria-expanded={open} aria-controls="adm-conn" onClick={() => setOpen(!open)}>
        <Plug className="adm-icon" aria-hidden="true" />
        {kindLabel} · {LAMP[reach].toLowerCase()}
      </button>
      <div className={`adm-conn${open ? ' is-open' : ''}`} id="adm-conn">
        <div>
          <div className="adm-conn__row">
            <Field label="Target">
              {(id) => (
                <select
                  id={id}
                  className="adm-input"
                  value={target.kind}
                  onChange={(e) => {
                    const kind = e.target.value as TargetKind
                    onTarget({ kind, url: kind === 'custom' ? target.url : presetUrl(kind) })
                  }}
                >
                  <option value="local">Local</option>
                  <option value="prod">Prod</option>
                  <option value="custom">Custom</option>
                </select>
              )}
            </Field>
            <Field label="API URL" error={reach === 'invalid'} hint={target.kind === 'prod' && target.url === '' ? 'No prod preset: set VITE_ADMIN_PROD_URL, or type the URL.' : undefined}>
              {(id) => (
                <input
                  id={id}
                  className="adm-input adm-input--mono"
                  value={target.url}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => onTarget({ kind: target.kind === 'local' ? 'custom' : target.kind, url: e.target.value })}
                  onBlur={(e) => {
                    const clean = normalizeBaseUrl(e.target.value)
                    if (clean && clean !== target.url) onTarget({ ...target, url: clean })
                  }}
                />
              )}
            </Field>
          </div>
          <div className="adm-scopes">
            <span className="adm-lamp" data-state={reach} role="status">
              {LAMP[reach]}
            </span>
            {isLocal ? null : <span className="adm-chip adm-chip--alarm">Prod</span>}
          </div>
        </div>
        <div>
          <div className="adm-token">
            <Field label="Access token · kept in memory only">
              {(id) => (
                <>
                  <input id={id} className="adm-input adm-input--mono" type={shown ? 'text' : 'password'} value={token} spellCheck={false} autoComplete="off" onChange={(e) => onToken(e.target.value)} />
                  <span className="adm-token__tools">
                    <button type="button" className="adm-iconbtn" aria-label={shown ? 'Hide token' : 'Show token'} aria-pressed={shown} onClick={() => setShown(!shown)}>
                      {shown ? <EyeOff className="adm-icon" aria-hidden="true" /> : <Eye className="adm-icon" aria-hidden="true" />}
                    </button>
                    <button type="button" className="adm-iconbtn" aria-label="Clear token" disabled={!hasToken} onClick={() => onToken('')}>
                      <Trash2 className="adm-icon" aria-hidden="true" />
                    </button>
                  </span>
                </>
              )}
            </Field>
          </div>
          <div className="adm-scopes">
            {hasToken ? (
              <>
                {REQUIRED.map((scope) => (
                  <span key={scope} className={`adm-chip ${scopes.includes(scope) ? 'adm-chip--ok' : 'adm-chip--miss'}`}>
                    {scopes.includes(scope) ? <Check className="adm-icon adm-icon--sm" aria-label="granted" /> : <X className="adm-icon adm-icon--sm" aria-label="not in the token" />}
                    {scope}
                  </span>
                ))}
                {expiresAt === null ? null : expiresAt <= checkedAt ? (
                  <span className="adm-chip adm-chip--miss">
                    <X className="adm-icon adm-icon--sm" aria-hidden="true" />
                    Expired {EXPIRY.format(expiresAt)}
                  </span>
                ) : (
                  <span className="adm-chip">Expires {EXPIRY.format(expiresAt)}</span>
                )}
              </>
            ) : (
              <span className="adm-chip adm-chip--miss">No token · listing, create, publish and delete are off</span>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
