import { useMutation } from '@tanstack/react-query'
import { ChevronLeft, Copy, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { adminApi, apiErrorMessage, type AdminClient } from './api'
import { lacksWalkthrough, sampleCase, validateCase, type CaseBody } from './caseModel'
import type { CaseRecord } from './cases'
import { CaseForm } from './CaseForm'
import { DocumentsPanel } from './DocumentsPanel'
import { JsonPanel } from './JsonPanel'
import type { StoredCase } from './storage'
import { AdminDialog } from './ui'

export type Notice = { ok: boolean; text: string }

type Tab = 'details' | 'documents' | 'json'
const TABS: Tab[] = ['details', 'documents', 'json']

type Props = {
  /** null: the new-case editor. */
  record: CaseRecord | null
  draftBody: CaseBody
  onDraftBody: (body: CaseBody) => void
  client: AdminClient | null
  hasToken: boolean
  host: string
  isLocal: boolean
  onCreated: (stored: StoredCase) => void
  onPublished: (id: string) => void
  onDeleted: (id: string) => void
  onClone: (body: CaseBody) => void
  onAttachBody: (id: string, body: CaseBody) => void
  onBack: () => void
  /** The last outcome, kept by the page so it survives the switch from the new-case editor to the saved case. */
  notice: Notice | null
  onNotice: (notice: Notice | null) => void
}

function CopyButton({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="adm-copy"
      aria-label={`Copy case ${label.toLowerCase()}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      <span className="adm-label">{label}</span> {value.length > 20 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value}
      <Copy className="adm-icon" aria-hidden="true" />
      <span aria-live="polite" className="adm-label">
        {copied ? 'Copied' : ''}
      </span>
    </button>
  )
}

export function Workbench({ record, draftBody, onDraftBody, client, hasToken, host, isLocal, onCreated, onPublished, onDeleted, onClone, onAttachBody, onBack, notice, onNotice }: Props) {
  const [tab, setTab] = useState<Tab>('details')
  const [asking, setAsking] = useState<'create' | 'publish' | 'delete' | null>(null)
  const [typed, setTyped] = useState('')
  const isNew = record === null
  const body = isNew ? draftBody : record.body
  const problems = isNew ? validateCase(draftBody) : []
  const untold = isNew ? draftBody.stages.filter(lacksWalkthrough).map((stage) => stage.number) : []
  const canAct = hasToken && client !== null

  const done = () => setAsking(null)
  const fail = (error: unknown) => (onNotice({ ok: false, text: apiErrorMessage(error) }), done())
  const create = useMutation({
    mutationFn: () => adminApi.create(client!, draftBody),
    onSuccess: (created) => {
      onNotice({ ok: true, text: 'Draft created.' })
      onCreated({ id: created.id, caseReference: created.caseReference, title: draftBody.title, price: draftBody.price, status: 'draft', body: draftBody })
      done()
    },
    onError: fail,
  })
  const publish = useMutation({
    mutationFn: () => adminApi.publish(client!, record!.id),
    onSuccess: () => (onNotice({ ok: true, text: 'Published: the case is live.' }), onPublished(record!.id), done()),
    onError: fail,
  })
  const remove = useMutation({
    mutationFn: () => adminApi.remove(client!, record!.id),
    onSuccess: () => (onDeleted(record!.id), done()),
    onError: fail,
  })
  const busy = create.isPending || publish.isPending || remove.isPending

  const onCreate = () => (isLocal ? create.mutate() : setAsking('create'))
  const title = isNew ? 'New case' : record.title

  return (
    <main className="adm-bench" id="adm-bench">
      <div className="adm-bench__head">
        <button type="button" className="adm-btn adm-btn--sm adm-back" onClick={onBack}>
          <ChevronLeft className="adm-icon" aria-hidden="true" />
          Cases
        </button>
        <div className="adm-bench__title">
          <h1 className="adm-title">{title || 'Untitled'}</h1>
          <span className={`adm-chip ${isNew ? '' : `adm-chip--${record.status}`}`}>{isNew ? 'unsaved' : record.status}</span>
        </div>
        {isNew ? null : (
          <div className="adm-ids">
            <CopyButton label="Id" value={record.id} />
            {record.caseReference ? <CopyButton label="Ref" value={record.caseReference} /> : null}
          </div>
        )}
        {isNew ? null : (
          <div className="adm-actions">
            {record.status === 'draft' ? (
              <button type="button" className="adm-btn adm-btn--primary" disabled={!canAct || busy} onClick={() => setAsking('publish')}>
                Publish
              </button>
            ) : null}
            <button type="button" className="adm-btn" disabled={!record.body} onClick={() => record.body && onClone(record.body)}>
              Clone to editor
            </button>
            <span className="adm-spacer" />
            <button type="button" className="adm-btn adm-btn--danger" disabled={!canAct || busy} onClick={() => (setTyped(''), setAsking('delete'))}>
              <Trash2 className="adm-icon" aria-hidden="true" />
              Delete
            </button>
          </div>
        )}
        {!isNew && !hasToken ? <p className="adm-hint">Publish and Delete need an access token.</p> : null}
        <div className="adm-tabs" role="tablist" aria-label="Case sections">
          {TABS.map((value) => (
            <button type="button" key={value} role="tab" id={`adm-tab-${value}`} aria-selected={tab === value} aria-controls={`adm-panel-${value}`} className="adm-tab" onClick={() => setTab(value)}>
              {value}
            </button>
          ))}
        </div>
      </div>

      {notice ? (
        <div className="adm-notice adm-notice--flush" role={notice.ok ? 'status' : 'alert'}>
          <span>{notice.text}</span>
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => onNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <section className="adm-panel" id="adm-panel-details" role="tabpanel" aria-labelledby="adm-tab-details" hidden={tab !== 'details'}>
        {body ? (
          <fieldset className="adm-fieldset" disabled={!isNew}>
            <legend className="adm-sr">Case details</legend>
            <CaseForm body={body} onChange={onDraftBody} />
          </fieldset>
        ) : (
          <div className="adm-notice">
            <span>The API cannot return a stored case, so its details are unknown. Paste its JSON in the JSON tab to see them here.</span>
          </div>
        )}
        {isNew && problems.length > 0 ? (
          <div className="adm-notice" role="status" aria-label="Problems">
            <div>
              <b>
                {problems.length} {problems.length === 1 ? 'problem' : 'problems'} before it can be created
              </b>
              <ul className="adm-problems">
                {problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </section>
      <section className="adm-panel" id="adm-panel-documents" role="tabpanel" aria-labelledby="adm-tab-documents" hidden={tab !== 'documents'}>
        <DocumentsPanel caseId={record?.id ?? null} body={body} client={client} confirmHost={isLocal ? null : host} />
      </section>
      <section className="adm-panel" id="adm-panel-json" role="tabpanel" aria-labelledby="adm-tab-json" hidden={tab !== 'json'}>
        {isNew ? (
          <JsonPanel value={draftBody} onApply={onDraftBody} onSample={() => onDraftBody(sampleCase())} />
        ) : record.body ? (
          <JsonPanel value={record.body} onApply={() => undefined} readOnly />
        ) : (
          <JsonPanel value={undefined} onApply={(next) => onAttachBody(record.id, next)} actionLabel="Use this body" />
        )}
      </section>

      {isNew ? (
        <div className="adm-formbar">
          <div className="adm-formbar__say">
            <div className="adm-flag" role="status" aria-label="Missing walkthroughs">
              {untold.length > 0 ? (
                <>
                  <TriangleAlert className="adm-icon" aria-hidden="true" />
                  <span>
                    No walkthrough: {untold.length === 1 ? 'stage' : 'stages'} {untold.join(', ')}
                  </span>
                </>
              ) : null}
            </div>
            <span className="adm-hint">{hasToken ? 'The draft is remembered in this browser once created.' : 'Creating needs an access token.'}</span>
          </div>
          <span className="adm-spacer" />
          <button type="button" className="adm-btn" onClick={() => onDraftBody(sampleCase())}>
            Reset
          </button>
          <button type="button" className="adm-btn adm-btn--primary" disabled={!canAct || problems.length > 0 || busy} onClick={onCreate}>
            {create.isPending ? 'Creating…' : 'Create draft'}
          </button>
        </div>
      ) : null}

      <AdminDialog open={asking === 'create'} title="Create on a remote backend?" confirmLabel="Create draft" busy={busy} onCancel={done} onConfirm={() => create.mutate()}>
        <p>
          Adds <b>{draftBody.title}</b> as a draft to <b className="adm-mono">{host}</b>.
        </p>
      </AdminDialog>
      <AdminDialog open={asking === 'publish'} title="Publish this case?" confirmLabel="Publish" busy={busy} onCancel={done} onConfirm={() => publish.mutate()}>
        <p>
          Makes <b>{record?.title}</b> live on <b className="adm-mono">{host}</b>: it is listed and users can get a copy.
        </p>
      </AdminDialog>
      <AdminDialog open={asking === 'delete'} title="Delete this case?" confirmLabel="Delete case" danger busy={busy} confirmDisabled={typed !== record?.title} onCancel={done} onConfirm={() => remove.mutate()}>
        <p>
          Soft-deletes <b>{record?.title}</b> on <b className="adm-mono">{host}</b>. It disappears from the catalogue and nobody can get a new copy. Copies users already have are not touched.
        </p>
        <div className="adm-field">
          <label className="adm-label" htmlFor="adm-delete-confirm">
            Type the title to confirm
          </label>
          <input id="adm-delete-confirm" className="adm-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" placeholder={record?.title} />
        </div>
      </AdminDialog>
    </main>
  )
}
