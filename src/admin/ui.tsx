import { useEffect, useId, useRef, type ReactNode } from 'react'

/** A label above one control, the hint or error line under it (id `<control id>-hint`, for `aria-describedby`). */
export function Field({ label, hint, error, wide, children }: { label: string; hint?: string; error?: boolean; wide?: boolean; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className={`adm-field${error ? ' adm-field--bad' : ''}`} style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <label className="adm-label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      {hint ? <span className="adm-hint" id={`${id}-hint`}>{hint}</span> : null}
    </div>
  )
}

type DialogProps = {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  confirmDisabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Native dialog: focus trap and Esc come with it. Both buttons are off while the action runs. */
export function AdminDialog({ open, title, children, confirmLabel, danger, busy, confirmDisabled, onConfirm, onCancel }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
      <div className="adm-dialog__actions">
        <button type="button" className="adm-btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" className={`adm-btn ${danger ? 'adm-btn--danger' : 'adm-btn--primary'}`} onClick={onConfirm} disabled={busy || confirmDisabled}>
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
