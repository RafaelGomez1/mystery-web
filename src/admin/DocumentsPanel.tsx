import { useMutation } from '@tanstack/react-query'
import { AudioLines, Image as ImageIcon, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { adminApi, apiErrorMessage, type AdminClient } from './api'
import { documentTargets, type CaseBody, type DocumentKind, type DocumentTarget } from './caseModel'
import { AdminDialog } from './ui'

const LIMIT_MB: Record<DocumentKind, number> = { cover: 10, character: 10, evidence: 10, phone: 25 }
const GROUPS: { kind: DocumentKind; title: string }[] = [
  { kind: 'cover', title: 'Cover' },
  { kind: 'character', title: 'Characters' },
  { kind: 'evidence', title: 'Evidence' },
  { kind: 'phone', title: 'Phone' },
]

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

type RowProps = { target: DocumentTarget; caseId: string; client: AdminClient | null; confirmHost: string | null }

function DocumentRow({ target, caseId, client, confirmHost }: RowProps) {
  const [picked, setPicked] = useState<{ file: File; url: string | null } | null>(null)
  const file = picked?.file ?? null
  const preview = picked?.url ?? null
  const [state, setState] = useState<'unknown' | 'stored' | 'removed'>('unknown')
  const [problem, setProblem] = useState<string | null>(null)
  const [asking, setAsking] = useState<'upload' | 'delete' | null>(null)
  const audio = target.kind === 'phone'

  // The preview URL is made when a file is picked (an event, not a render) and revoked when replaced or unmounted.
  const live = useRef<string | null>(null)
  useEffect(() => () => {
    if (live.current) URL.revokeObjectURL(live.current)
  }, [])
  const pick = (next: File | null) => {
    if (live.current) URL.revokeObjectURL(live.current)
    live.current = next && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(next) : null
    setPicked(next ? { file: next, url: live.current } : null)
  }

  const upload = useMutation({
    mutationFn: () => adminApi.storeDocument(client!, caseId, target.kind, target.targetId, file!),
    onSuccess: () => (setState('stored'), setProblem(null)),
    onError: (error) => setProblem(apiErrorMessage(error)),
    onSettled: () => setAsking(null),
  })
  const remove = useMutation({
    mutationFn: () => adminApi.deleteDocument(client!, caseId, target.kind, target.targetId),
    onSuccess: () => (setState('removed'), pick(null), setProblem(null)),
    onError: (error) => setProblem(apiErrorMessage(error)),
    onSettled: () => setAsking(null),
  })

  const choose = (chosen: File | undefined) => {
    if (!chosen) return
    const limit = LIMIT_MB[target.kind]
    if (chosen.size > limit * 1024 * 1024) return setProblem(`${chosen.name} is ${size(chosen.size)}; the limit is ${limit} MB.`), pick(null)
    if (!chosen.type.startsWith(audio ? 'audio/' : 'image/')) return setProblem(`${chosen.name} is not ${audio ? 'an audio recording' : 'an image'}.`), pick(null)
    setProblem(null)
    pick(chosen)
  }
  const run = (action: 'upload' | 'delete') => (confirmHost ? setAsking(action) : (action === 'upload' ? upload : remove).mutate())
  const busy = upload.isPending || remove.isPending
  const name = target.label

  return (
    <div className="adm-docrow">
      <div className={`adm-thumb${state === 'stored' ? ' adm-thumb--set' : ''}${audio ? ' adm-thumb--wide' : ''}`}>
        {preview && !audio ? <img src={preview} alt="" /> : audio ? <AudioLines className="adm-icon" aria-hidden="true" /> : <ImageIcon className="adm-icon" aria-hidden="true" />}
      </div>
      <div className="adm-docrow__main">
        <div className="adm-docrow__name">{name}</div>
        <div className="adm-docrow__state">
          <span className={`adm-chip ${state === 'stored' ? 'adm-chip--ok' : 'adm-chip--miss'}`}>{state === 'stored' ? 'Stored this session' : state === 'removed' ? 'Removed' : 'Unknown'}</span>
          {target.detail ? <span className="adm-hint">{target.detail}</span> : null}
          {file ? <span className="adm-hint adm-mono">{file.name} · {size(file.size)}</span> : null}
        </div>
        {preview && audio ? <audio controls src={preview} className="adm-audio" aria-label={`Preview of ${name}`} /> : null}
        {problem ? <span className="adm-hint adm-hint--bad" role="alert">{problem}</span> : null}
      </div>
      <div className="adm-docrow__ctl">
        <label className="adm-file">
          <input type="file" accept={audio ? 'audio/*' : 'image/*'} aria-label={`Choose file for ${name}`} onChange={(e) => choose(e.target.files?.[0])} />
          <span className="adm-btn adm-btn--sm">{file ? 'Change' : 'Choose file'}</span>
        </label>
        <button type="button" className="adm-btn adm-btn--sm adm-btn--primary" disabled={!file || !client || busy} onClick={() => run('upload')} aria-label={`Upload ${name}`}>
          <Upload className="adm-icon" aria-hidden="true" />
          Upload
        </button>
        <button type="button" className="adm-btn adm-btn--sm adm-btn--danger" disabled={!client || busy} onClick={() => run('delete')} aria-label={`Delete document of ${name}`}>
          <Trash2 className="adm-icon" aria-hidden="true" />
        </button>
      </div>
      <AdminDialog
        open={asking !== null}
        title={asking === 'delete' ? 'Delete this document?' : 'Upload this document?'}
        confirmLabel={asking === 'delete' ? 'Delete document' : 'Upload'}
        danger={asking === 'delete'}
        busy={busy}
        onCancel={() => setAsking(null)}
        onConfirm={() => (asking === 'delete' ? remove : upload).mutate()}
      >
        <p>
          {asking === 'delete' ? 'Deletes' : 'Replaces'} the {target.kind} document <b>{name}</b> on <b className="adm-mono">{confirmHost}</b>. Every purchased copy of this case shares it.
        </p>
      </AdminDialog>
    </div>
  )
}

type Props = { caseId: string | null; body: CaseBody | undefined; client: AdminClient | null; confirmHost: string | null }

export function DocumentsPanel({ caseId, body, client, confirmHost }: Props) {
  if (!caseId) {
    return (
      <div className="adm-notice">
        <span>Create the draft first: documents belong to a saved catalogue case.</span>
      </div>
    )
  }
  const targets = documentTargets(body)
  return (
    <div className="adm-stack">
      <div className="adm-notice">
        <span>
          Documents belong to the catalogue case, so every purchased copy shares them. Uploading replaces; deleting affects every copy. Images up to 10 MB, phone audio up to 25 MB. These endpoints need no token. The API cannot say what is stored, so a row only knows what happened in this session.
        </span>
      </div>
      {body ? null : (
        <div className="adm-notice">
          <span>The body of this case is unknown, so only the cover is listed. Paste its JSON in the JSON tab to get the characters, evidence and phone events.</span>
        </div>
      )}
      {GROUPS.map(({ kind, title }) => {
        const rows = targets.filter((target) => target.kind === kind)
        if (rows.length === 0) return null
        return (
          <section className="adm-group" key={kind}>
            <div className="adm-group__head">
              <h2>
                {title} {kind === 'cover' ? null : <span className="adm-count">{rows.length}</span>}
              </h2>
            </div>
            <div className="adm-stack adm-stack--tight">
              {rows.map((target) => (
                <DocumentRow key={`${target.kind}:${target.targetId ?? ''}`} target={target} caseId={caseId} client={client} confirmHost={confirmHost} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
