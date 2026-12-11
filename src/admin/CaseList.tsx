import { Plus, RefreshCw, Search } from 'lucide-react'
import { useState } from 'react'
import { matches, priceLabel, type CaseRecord } from './cases'

export type StatusFilter = 'all' | 'live' | 'draft'

type Props = {
  records: CaseRecord[]
  selectedId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  query: string
  onQuery: (query: string) => void
  filter: StatusFilter
  onFilter: (filter: StatusFilter) => void
  hasToken: boolean
  loading: boolean
  error: string | null
  refreshing: boolean
  onRefresh: () => void
  onTrack: (id: string) => void
}

const FILTERS: StatusFilter[] = ['all', 'live', 'draft']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function CaseList({ records, selectedId, onSelect, onNew, query, onQuery, filter, onFilter, hasToken, loading, error, refreshing, onRefresh, onTrack }: Props) {
  const [trackId, setTrackId] = useState('')
  const shown = records.filter((record) => (filter === 'all' || record.status === filter) && matches(record, query))
  const validId = UUID.test(trackId.trim())

  return (
    <aside className="adm-list" aria-label="Cases">
      <div className="adm-list__head">
        <div className="adm-search">
          <Search className="adm-icon" aria-hidden="true" />
          <input className="adm-input" type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search title, reference or id" aria-label="Search cases" autoComplete="off" />
        </div>
        <div className="adm-filters" role="group" aria-label="Filter by status">
          {FILTERS.map((value) => (
            <button type="button" key={value} className="adm-filter" aria-pressed={filter === value} onClick={() => onFilter(value)}>
              {value}
            </button>
          ))}
        </div>
        <div className="adm-list__count">
          <span className="adm-label" role="status">
            {shown.length} {shown.length === 1 ? 'case' : 'cases'}
          </span>
          <button type="button" className="adm-btn adm-btn--sm" onClick={onRefresh} disabled={!hasToken || refreshing}>
            <RefreshCw className="adm-icon" aria-hidden="true" />
            {refreshing ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>
      <ul className="adm-rows">
        {error ? (
          <li className="adm-empty adm-empty--tight" role="alert">
            <p>{error}</p>
          </li>
        ) : null}
        {!hasToken ? (
          <li className="adm-empty adm-empty--tight">
            <p>Add an access token to load the live catalogue. Drafts from this browser are listed below.</p>
          </li>
        ) : loading ? (
          <li className="adm-empty adm-empty--tight">
            <p>Loading the catalogue…</p>
          </li>
        ) : null}
        {shown.length === 0 && hasToken && !loading && !error ? (
          <li className="adm-empty adm-empty--tight">
            <h2 className="adm-title">{query ? 'No match' : 'Nothing here'}</h2>
            <p>{query ? `No case matches “${query}”. A draft made elsewhere is not listed: add it by id below.` : 'No case in this view yet.'}</p>
          </li>
        ) : null}
        {shown.map((record) => (
          <li key={record.id}>
            <button type="button" className="adm-row" aria-current={record.id === selectedId} onClick={() => onSelect(record.id)}>
              <span className="adm-row__top">
                <span className="adm-row__title">{record.title}</span>
                <span className={`adm-chip adm-chip--${record.status}`}>{record.status}</span>
              </span>
              <span className="adm-row__meta">
                <span>{record.caseReference ?? 'no reference'}</span>
                <span>{priceLabel(record.price)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="adm-list__foot">
        <button type="button" className="adm-btn adm-btn--primary" onClick={onNew}>
          <Plus className="adm-icon" aria-hidden="true" />
          New case
        </button>
        <label className="adm-label" htmlFor="adm-track">
          Track a draft by id
        </label>
        <form
          className="adm-add-id"
          onSubmit={(e) => {
            e.preventDefault()
            if (!validId) return
            onTrack(trackId.trim().toLowerCase())
            setTrackId('')
          }}
        >
          <input id="adm-track" className="adm-input adm-input--mono" value={trackId} onChange={(e) => setTrackId(e.target.value)} placeholder="catalogue case id (UUID)" spellCheck={false} autoComplete="off" />
          <button type="submit" className="adm-btn adm-btn--sm" disabled={!validId}>
            Add
          </button>
        </form>
      </div>
    </aside>
  )
}
