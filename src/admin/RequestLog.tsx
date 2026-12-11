import { ChevronRight } from 'lucide-react'
import type { LogEntry } from './api'

export function RequestLog({ entries, onClear }: { entries: LogEntry[]; onClear: () => void }) {
  return (
    <details className="adm-log">
      <summary>
        <span className="adm-label">Request log</span>
        <span className="adm-chip">{entries.length}</span>
        <ChevronRight className="adm-icon adm-chev" aria-hidden="true" />
      </summary>
      {entries.length === 0 ? (
        <p className="adm-log__empty">Nothing yet. Every call this page makes shows up here, without the token.</p>
      ) : (
        <>
          <ul className="adm-log__list">
            {[...entries].reverse().map((entry) => (
              <li key={entry.id}>
                <span>{entry.at}</span>
                <span>{entry.method}</span>
                <span className="adm-log__path">
                  {entry.path}
                  {entry.detail ? <span className="adm-log__detail">{entry.detail}</span> : null}
                </span>
                <span className={entry.ok ? 'adm-ok' : 'adm-bad'}>{entry.status === 0 ? 'ERR' : entry.status}</span>
              </li>
            ))}
          </ul>
          <div className="adm-log__foot">
            <button type="button" className="adm-btn adm-btn--sm" onClick={onClear}>
              Clear log
            </button>
          </div>
        </>
      )}
    </details>
  )
}
