import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type BoardNote, type Character } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'
import { IconButton } from './IconButton'
import { IconPencil, IconPin, IconTrash } from './Icons'

const MAX_NOTES = 50
const MAX_TEXT = 500

type Group = { key: string; title: string; notes: BoardNote[]; character?: Character }

/** A suspect's face, or their initials when there is no portrait or it fails to load (signed URLs expire). */
function Mugshot({ character, size }: { character: Character; size: number }) {
  const [failed, setFailed] = useState(false)
  if (!character.imageUrl || failed) {
    const initials = character.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('')
    return (
      <span className="mug__initials" aria-hidden="true">
        {initials}
      </span>
    )
  }
  return <img src={character.imageUrl} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} />
}

export function Board({ investigationId, caseId, caseTitle }: { investigationId: string; caseId: string; /** Typed on the report slip. */ caseTitle?: string }) {
  const { t } = useTranslation()
  const { getTokens, userName } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [characterId, setCharacterId] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const draftId = useRef<string | null>(null)
  const [removing, setRemoving] = useState<BoardNote | null>(null)

  const board = useQuery({ queryKey: ['board', investigationId], queryFn: () => api.searchBoard('LEAD', investigationId) })
  const characters = useQuery({
    queryKey: ['characters', caseId, investigationId],
    queryFn: () => api.searchCharacters('LEAD', caseId, investigationId),
  })

  // The Lead receives no board events: re-read after every own write, successful or not.
  const write = useMutation({
    mutationFn: async (job: { kind: 'add' | 'edit' | 'remove'; run: (token: string) => Promise<void> }) =>
      job.run((await getTokens()).accessToken),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['board', investigationId] }),
  })

  const charList = characters.data ?? []
  const groups: Group[] = []
  if (board.data) {
    if (board.data.generalNotes.length) groups.push({ key: 'general', title: t('board.generalTitle'), notes: board.data.generalNotes })
    for (const c of board.data.characterNotes) {
      groups.push({ key: c.characterId, title: c.name, notes: c.notes, character: charList.find((x) => x.id === c.characterId) })
    }
  }
  const total = groups.reduce((n, g) => n + g.notes.length, 0)
  const full = total >= MAX_NOTES
  const trimmed = text.trim()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!trimmed || full) return
    // One id per draft: a retry after a lost response reuses it, so the API's idempotency prevents a duplicate.
    draftId.current ??= crypto.randomUUID()
    const note = { noteId: draftId.current, text: trimmed, characterId: characterId || undefined }
    write.mutate(
      { kind: 'add', run: (tk) => api.addNote(tk, investigationId, note) },
      {
        onSuccess: () => {
          draftId.current = null
          setText('')
        },
      },
    )
  }

  const saveEdit = (event: FormEvent) => {
    event.preventDefault()
    if (!editing || !editing.text.trim()) return
    const { id, text: value } = editing
    write.mutate(
      { kind: 'edit', run: (tk) => api.editNote(tk, investigationId, id, value.trim()) },
      { onSuccess: () => setEditing(null) },
    )
  }

  if (board.isPending) return <p className="panel__muted">{t('board.loading')}</p>
  if (board.isError) {
    return (
      <div className="notice" role="alert">
        <span>{errorMessage(board.error)}</span>
        <button type="button" className="btn btn--secondary" onClick={() => void board.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    )
  }

  const canAdd = can('board:add-note')
  const canEdit = can('board:edit-note')
  const canRemove = can('board:remove-note')
  const busy = write.isPending

  const about = charList.find((c) => c.id === characterId)
  const pickAbout = (id: string) => {
    draftId.current = null
    setCharacterId(id)
  }

  return (
    <div className="board">
      <form className="board__form" onSubmit={submit}>
        {/* A police report slip: a paper desk object, typed. */}
        <div className="slip">
          <div className="slip__head">
            <h3 className="slip__title">{t('board.slipTitle')}</h3>
            <span className="slip__no">{t('board.slipNumber', { n: String(total + 1).padStart(3, '0') })}</span>
          </div>
          {caseTitle && (
            <p className="slip__row">
              <span>{t('board.slipCase')}</span>
              <b>{caseTitle}</b>
            </p>
          )}
          <p className="slip__row">
            <span>{t('board.slipAbout')}</span>
            <b>{about?.name ?? t('board.general')}</b>
          </p>
          <label className="slip__field">
            <span className="sr-only">{t('board.textLabel')}</span>
            <textarea
              name="note"
              rows={3}
              maxLength={MAX_TEXT}
              value={text}
              placeholder={t('board.textPlaceholder')}
              autoComplete="off"
              aria-describedby="slip-left"
              onChange={(e) => {
                draftId.current = null
                setText(e.target.value)
              }}
            />
          </label>
          <p className="slip__foot">
            <span translate="no">{t('board.slipAgent', { name: userName ?? t('header.defaultName') })}</span>
            <span id="slip-left">{t('board.left', { count: MAX_TEXT - text.length })}</span>
          </p>
        </div>

        <fieldset className="mugs">
          <legend className="label">{t('board.characterLabel')}</legend>
          <div className="mugs__grid">
            <label className="mug mug--general">
              <input type="radio" name="about" value="" checked={characterId === ''} onChange={() => pickAbout('')} />
              <span>{t('board.general')}</span>
            </label>
            {charList.map((c) => (
              <label className="mug" key={c.id} title={c.name}>
                <input type="radio" name="about" value={c.id} checked={characterId === c.id} onChange={() => pickAbout(c.id)} aria-label={c.name} />
                <Mugshot character={c} size={64} />
              </label>
            ))}
          </div>
        </fieldset>

        <div className="board__submit">
          <button type="submit" className="btn btn--primary" disabled={!trimmed || full || busy || !canAdd}>
            <IconPin size={18} />
            <span>{write.isPending && write.variables.kind === 'add' ? t('board.adding') : t('board.add')}</span>
          </button>
          <p className="board__count" aria-live="polite">
            {t('board.count', { count: total, max: MAX_NOTES })}
          </p>
        </div>
        {full && <p className="reason">{t('board.full')}</p>}
        {!canAdd && <p className="reason">{t('board.noScope')}</p>}
        {write.isError && (
          <div className="notice" role="alert">
            <strong>{t('board.failed')}</strong>
            <span>{errorMessage(write.error)}</span>
          </div>
        )}
      </form>

      {groups.length === 0 ? (
        <div className="board__empty">
          <IconPin size={40} />
          <h3>{t('board.emptyTitle')}</h3>
          <p>{t('board.emptyText')}</p>
        </div>
      ) : (
        <div className="board__groups">
          {groups.map((g) => (
            <section className={`board__group${g.character ? '' : ' board__group--general'}`} key={g.key} aria-label={g.title}>
              <h3 className="group__head">
                {g.character && <Mugshot character={g.character} size={28} />}
                <span className="group__name">{g.title}</span>
                <span className="group__n"> · {t('board.notesCount', { count: g.notes.length })}</span>
              </h3>
              <ul className="board__notes">
                {g.notes.map((n) => (
                  <li className="note" key={n.id}>
                    {editing?.id === n.id ? (
                      <form onSubmit={saveEdit} className="note__edit">
                        <label className="field">
                          <span className="sr-only">{t('board.editTextLabel')}</span>
                          <textarea
                            className="field__input"
                            rows={3}
                            maxLength={MAX_TEXT}
                            value={editing.text}
                            autoComplete="off"
                            onChange={(e) => setEditing({ id: n.id, text: e.target.value })}
                          />
                        </label>
                        <div className="note__actions">
                          <button type="submit" className="btn btn--primary" disabled={busy || !editing.text.trim()}>
                            {write.isPending && write.variables.kind === 'edit' ? t('board.saving') : t('board.save')}
                          </button>
                          <button type="button" className="btn btn--secondary" onClick={() => setEditing(null)}>
                            {t('common.cancel')}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <p className="note__text">{n.text}</p>
                        <div className="note__actions">
                          <IconButton
                            icon={IconPencil}
                            label={t('board.editLabel', { text: n.text })}
                            tip={t('board.edit')}
                            disabled={busy || !canEdit}
                            onClick={() => setEditing({ id: n.id, text: n.text })}
                          />
                          <IconButton
                            icon={IconTrash}
                            label={t('board.removeLabel', { text: n.text })}
                            tip={t('board.remove')}
                            disabled={busy || !canRemove}
                            onClick={() => setRemoving(n)}
                          />
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={t('board.removeTitle')}
        confirmLabel={t('board.removeConfirm')}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const n = removing
          setRemoving(null)
          if (n) write.mutate({ kind: 'remove', run: (tk) => api.removeNote(tk, investigationId, n.id) })
        }}
      >
        <p>{t('board.removeText')}</p>
        {removing && <p className="note__quote">{removing.text}</p>}
      </ConfirmDialog>
    </div>
  )
}
