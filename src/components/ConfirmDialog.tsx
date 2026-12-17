import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  /** While the action runs: both buttons are disabled, the confirm button reads `busyLabel`, Esc does nothing. */
  busy?: boolean
  busyLabel?: string
  className?: string
}

/** In-character confirmation for irreversible actions. Native dialog: focus trap and Esc come for free. */
export function ConfirmDialog({ open, title, children, confirmLabel, onConfirm, onCancel, busy, busyLabel, className }: Props) {
  const { t } = useTranslation()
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
      className={className ? `confirm ${className}` : 'confirm'}
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
      onCancel={(event) => {
        if (busy) event.preventDefault()
        else onCancel()
      }}
      onClose={(event) => {
        // The browser reports a close late: by then the dialog may be open again, and that one stays.
        if (!busy && !event.currentTarget.open) onCancel()
      }}
    >
      <h2 className="confirm__title" id={titleId}>
        {title}
      </h2>
      <div className="confirm__body">{children}</div>
      <div className="confirm__actions">
        <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={busy}>
          {t('common.cancel')}
        </button>
        <button type="button" className="btn btn--primary" onClick={onConfirm} disabled={busy}>
          {busy && busyLabel ? busyLabel : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
