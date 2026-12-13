import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import '../styles/admin.css'
import { adminApi, apiErrorMessage, isLocalUrl, nextLogId, cleanTokenText, normalizeBaseUrl, ping, tokenExpiry, tokenScopes, type AdminClient, type LogEntry } from './api'
import { sampleCase, type CaseBody } from './caseModel'
import { mergeCases } from './cases'
import { CaseList, type StatusFilter } from './CaseList'
import { ConnectionBar } from './ConnectionBar'
import { RequestLog } from './RequestLog'
import { loadDrafts, loadTarget, saveDrafts, saveTarget, type StoredCase, type Target } from './storage'
import { Workbench, type Notice } from './Workbench'

const NEW = 'new'

/**
 * Admin catalogue workshop. Dev builds only (see App.tsx): it has no sign-in, the access token typed in the bar
 * is the only protection, and the backend it talks to is chosen on the page.
 */
export default function AdminCatalogue() {
  const queryClient = useQueryClient()
  const [target, setTargetState] = useState<Target>(loadTarget)
  const [token, setTokenState] = useState('')
  // When the token was last typed: an expiry is judged against this, so render stays pure.
  const [tokenAt, setTokenAt] = useState(() => Date.now())
  const setToken = (next: string) => {
    setTokenState(next)
    setTokenAt(Date.now())
  }
  const [log, setLog] = useState<LogEntry[]>([])
  const [selected, setSelected] = useState<string>(NEW)
  const [view, setView] = useState<'list' | 'bench'>('list')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [draftBody, setDraftBody] = useState<CaseBody>(sampleCase)
  // Drafts written during this visit, per backend; anything not written yet is read from storage.
  const [written, setWritten] = useState<Record<string, StoredCase[]>>({})
  const [notice, setNotice] = useState<Notice | null>(null)

  const baseUrl = normalizeBaseUrl(target.url)
  const isLocal = target.kind === 'local' || (baseUrl !== null && isLocalUrl(baseUrl))
  const host = baseUrl ? new URL(baseUrl).host : ''
  const cleanToken = cleanTokenText(token)
  const hasToken = cleanToken !== ''

  const addLog = useCallback((entry: Omit<LogEntry, 'id' | 'at'>) => {
    setLog((current) => [...current.slice(-99), { ...entry, id: nextLogId(), at: new Date().toLocaleTimeString('en-GB') }])
  }, [])
  const client = useMemo<AdminClient | null>(() => (baseUrl ? { baseUrl, token: cleanToken, log: addLog } : null), [baseUrl, cleanToken, addLog])

  const reachability = useQuery({ queryKey: ['admin-ping', baseUrl], queryFn: () => ping(baseUrl!), enabled: baseUrl !== null, retry: false, staleTime: 15_000 })
  const reach = baseUrl === null ? 'invalid' : reachability.isPending ? 'checking' : reachability.data ? 'up' : 'down'

  const listKey = ['admin-cases', baseUrl, cleanToken]
  const live = useQuery({ queryKey: listKey, queryFn: () => adminApi.list(client!), enabled: client !== null && hasToken, retry: false })

  // Drafts are kept per backend, so a local draft id never shows against prod.
  const stored = useMemo(() => (baseUrl ? (written[baseUrl] ?? loadDrafts(baseUrl)) : []), [baseUrl, written])
  const records = useMemo(() => mergeCases(live.data, stored), [live.data, stored])
  const record = records.find((item) => item.id === selected) ?? null
  const isNew = selected === NEW || record === null

  const writeStored = (next: StoredCase[]) => {
    if (!baseUrl) return
    saveDrafts(baseUrl, next)
    setWritten((current) => ({ ...current, [baseUrl]: next }))
  }
  const refreshList = () => void queryClient.invalidateQueries({ queryKey: ['admin-cases'] })

  const setTarget = (next: Target) => {
    setTargetState(next)
    saveTarget(next)
    setSelected(NEW)
    setView('list')
    setLog([])
  }
  const open = (id: string) => {
    setSelected(id)
    setView('bench')
    setNotice(null)
    window.scrollTo?.(0, 0)
  }

  return (
    <div className={`adm${isLocal ? '' : ' adm--prod'}`} data-view={view}>
      <ConnectionBar target={target} onTarget={setTarget} token={token} onToken={setToken} scopes={tokenScopes(cleanToken)} expiresAt={tokenExpiry(cleanToken)} checkedAt={tokenAt} reach={reach} isLocal={isLocal} />
      {reach === 'down' ? (
        <div className="adm-notice adm-notice--banner" role="alert">
          <span>
            Cannot reach <b className="adm-mono">{baseUrl}</b>. Start the backend and allow this page&apos;s origin:{' '}
            <code className="adm-mono">CORS_ALLOWED_ORIGINS={window.location.origin}</code>
          </span>
        </div>
      ) : null}
      <div className="adm-shell">
        <CaseList
          records={records}
          selectedId={isNew ? null : selected}
          onSelect={open}
          onNew={() => open(NEW)}
          query={query}
          onQuery={setQuery}
          filter={filter}
          onFilter={setFilter}
          hasToken={hasToken}
          loading={live.isLoading}
          error={live.isError ? apiErrorMessage(live.error) : null}
          refreshing={live.isFetching}
          onRefresh={refreshList}
          onTrack={(id) => {
            if (!stored.some((item) => item.id === id)) writeStored([...stored, { id, title: 'Tracked draft', status: 'draft' }])
            open(id)
          }}
        />
        <Workbench
          key={`${baseUrl}:${isNew ? NEW : selected}`}
          record={isNew ? null : record}
          draftBody={draftBody}
          onDraftBody={setDraftBody}
          client={client}
          hasToken={hasToken}
          host={host}
          isLocal={isLocal}
          onCreated={(created) => {
            writeStored([created, ...stored.filter((item) => item.id !== created.id)])
            refreshList()
            setSelected(created.id)
          }}
          onPublished={(id) => {
            writeStored(stored.map((item) => (item.id === id ? { ...item, status: 'live' } : item)))
            refreshList()
          }}
          onDeleted={(id) => {
            writeStored(stored.filter((item) => item.id !== id))
            refreshList()
            setSelected(NEW)
            setView('list')
          }}
          onClone={(body) => {
            setDraftBody(JSON.parse(JSON.stringify(body)) as CaseBody)
            open(NEW)
          }}
          onAttachBody={(id, body) => {
            const known = records.find((item) => item.id === id)
            const kept = stored.filter((item) => item.id !== id)
            writeStored([...kept, { id, caseReference: known?.caseReference, title: known?.title ?? body.title, price: known?.price ?? body.price, status: known?.status ?? 'draft', body }])
          }}
          onBack={() => setView('list')}
          notice={notice}
          onNotice={setNotice}
        />
      </div>
      <RequestLog entries={log} onClear={() => setLog([])} />
    </div>
  )
}
