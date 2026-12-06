import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type BoardNote, type Character } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useScopes } from '../auth/useScopes'
import { errorMessage } from '../i18n'
import { ConfirmDialog } from './ConfirmDialog'

const MAX_NOTES = 50
const MAX_TEXT = 500

type Group = { key: string; title: string; notes: BoardNote[]; character?: Character }

export function Board({ investigationId, caseId }: { investigationId: string; caseId: string }) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const { can } = useScopes()
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [characterId, setCharacterId] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const draftId = useRef<string | null>(null)
  const [removing, setRemoving] = useState<BoardNote | null>(null)

  const board = useQuery({ queryKey: ['board', investigationId], queryFn: () => api.searchBoard(investigationId) })
  const characters = useQuery({
    queryKey: ['characters', caseId, investigationId],
    queryFn: () => api.searchCharacters(caseId, investigationId),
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

  return (
    <div className="board">
      <p className="panel__muted">{t('board.intro')}</p>

      <form className="board__form" onSubmit={submit}>
        <label className="field">
          <span className="field__label">{t('board.textLabel')}</span>
          <textarea
            className="field__input"
            name="note"
            rows={3}
            maxLength={MAX_TEXT}
            value={text}
            placeholder={t('board.textPlaceholder')}
            autoComplete="off"
            onChange={(e) => {
              draftId.current = null
              setText(e.target.value)
            }}
          />
        </label>
        <p className="field__hint">{t('board.left', { count: MAX_TEXT - text.length })}</p>
        <label className="field">
          <span className="field__label">{t('board.characterLabel')}</span>
          <select className="field__input" value={characterId} onChange={(e) => {
              draftId.current = null
              setCharacterId(e.target.value)
            }}>
            <option value="">{t('board.general')}</option>
            {charList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className="board__submit">
          <button type="submit" className="btn btn--primary" disabled={!trimmed || full || busy || !canAdd}>
            {write.isPending && write.variables.kind === 'add' ? t('board.adding') : t('board.add')}
          </button>
          <p className="board__count" aria-live="polite">
            {t('board.count', { count: total, max: MAX_NOTES })}
          </p>
        </div>
        {full && <p className="reason">{t('board.full')}</p>}
        {!canAdd && <p className="reason">{t('board.noScope')}</p>}
      </form>

      {write.isError && (
        <div className="notice" role="alert">
          <strong>{t('board.failed')}</strong>
          <span>{errorMessage(write.error)}</span>
        </div>
      )}

      {groups.length === 0 ? (
        <p className="panel__muted">{t('board.empty')}</p>
      ) : (
        groups.map((g) => (
          <section className="board__group" key={g.key} aria-label={g.title}>
            <h3 className="section-title">{g.title}</h3>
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
                        <button
                          type="button"
                          className="btn btn--ghost"
                          disabled={busy || !canEdit}
                          aria-label={t('board.editLabel', { text: n.text })}
                          onClick={() => setEditing({ id: n.id, text: n.text })}
                        >
                          {t('board.edit')}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost"
                          disabled={busy || !canRemove}
                          aria-label={t('board.removeLabel', { text: n.text })}
                          onClick={() => setRemoving(n)}
                        >
                          {t('board.remove')}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <section className="cork" aria-labelledby="cork-title">
        <h3 className="section-title" id="cork-title">
          {t('board.preview')}
        </h3>
        {groups.length === 0 ? (
          <p className="panel__muted">{t('board.previewEmpty')}</p>
        ) : (
          <div className="cork__surface">
            {groups.map((g) => (
              <div className="cork__group" key={g.key}>
                <p className="cork__title">
                  {g.character && <img src={g.character.imageUrl} alt="" width={40} height={52} className="cork__photo" />}
                  {g.title}
                </p>
                {g.notes.map((n) => (
                  <p className="cork__note" key={n.id}>
                    {n.text}
                  </p>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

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
