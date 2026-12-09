import { useMutation } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type InviteCode } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { errorMessage } from '../i18n'
import { IconButton } from './IconButton'
import { IconCheck, IconClose, IconCopy } from './Icons'
import { joinLink } from './inviteUtils'

export function InvitePanel({ investigationId }: { investigationId: string }) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const [invite, setInvite] = useState<InviteCode>()
  const [expiredCode, setExpiredCode] = useState<string>()
  const [qr, setQr] = useState<{ link: string; url: string }>()
  const [open, setOpen] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const showRef = useRef<HTMLButtonElement>(null)
  const issueRef = useRef<HTMLButtonElement>(null)

  const issue = useMutation({
    mutationFn: async () => api.issueInviteCode((await getTokens()).accessToken, investigationId),
    onSuccess: (issued) => {
      setInvite(issued)
      setOpen(true)
    },
  })

  // No countdown on screen: one timer flips the card to "expired" when the code runs out.
  useEffect(() => {
    if (!invite) return
    const id = setTimeout(() => setExpiredCode(invite.code), Math.max(0, new Date(invite.expiresAt).getTime() - Date.now()))
    return () => clearTimeout(id)
  }, [invite])
  const expired = Boolean(invite) && expiredCode === invite?.code
  const active = Boolean(invite) && !expired
  const link = invite ? joinLink(invite.code) : undefined

  useEffect(() => {
    if (!link) return
    let cancelled = false
    // Dark modules on paper: a scanner needs a light quiet zone even in the dark theme.
    QRCode.toDataURL(link, { margin: 2, width: 280, color: { dark: '#2a2017', light: '#f2e6cc' } })
      .then((url) => !cancelled && setQr({ link, url }))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [link])

  // The dialog is open only while the code is valid; an expiry closes it.
  const showDialog = open && active
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (showDialog && !dialog.open) dialog.showModal()
    if (!showDialog && dialog.open) dialog.close()
  }, [showDialog])

  const [copied, setCopied] = useState<string>()
  const [manual, setManual] = useState<string>()
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(undefined), 2000)
    return () => clearTimeout(id)
  }, [copied])

  const code = invite?.code
  // The button copies the bare code (what /join's field expects); the QR is what carries the link.
  const copyCode = async () => {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(code)
    } catch {
      // No clipboard (insecure context, denied): reveal the code, selected, for a manual copy.
      setManual(code)
    }
  }

  const close = () => {
    setOpen(false)
    // The button the dialog opened from is gone by now: focus "Mostrar QR", or "Generar un código nuevo" after an expiry.
    requestAnimationFrame(() => (showRef.current ?? issueRef.current)?.focus())
  }

  const isCopied = Boolean(code) && copied === code
  return (
    <section className="invite" aria-labelledby="invite-title">
      <h3 className="invite__title" id="invite-title">
        {t('invite.title')}
      </h3>
      <p className="invite__hint">{t('invite.hint')}</p>

      {active && (
        <div className="invite__live">
          <p className="label">{t('invite.active')}</p>
          <button ref={showRef} type="button" className="btn btn--secondary" onClick={() => setOpen(true)}>
            {t('invite.show')}
          </button>
        </div>
      )}
      {expired && (
        <p className="invite__expired" role="status">
          {t('invite.expired')}
        </p>
      )}
      {issue.isError && (
        <p className="form-note form-note--dark" role="alert">
          {errorMessage(issue.error)}
        </p>
      )}
      {!active && (
        <button ref={issueRef} type="button" className="btn btn--primary invite__issue" onClick={() => issue.mutate()} disabled={issue.isPending}>
          {issue.isPending ? t('invite.issuing') : expired ? t('invite.renew') : t('invite.issue')}
        </button>
      )}

      <dialog
        ref={dialogRef}
        className="qr-dialog"
        aria-labelledby="qr-dialog-title"
        onClose={close}
        onClick={(e) => {
          // A click on the backdrop lands on the dialog itself, outside its box.
          if (e.target !== e.currentTarget) return
          const box = e.currentTarget.getBoundingClientRect()
          const outside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom
          if (outside) e.currentTarget.close()
        }}
      >
        <div className="qr-dialog__head">
          <h2 className="qr-dialog__title" id="qr-dialog-title">
            {t('invite.dialogTitle')}
          </h2>
          <IconButton icon={IconClose} variant="ghost" label={t('common.close')} onClick={() => dialogRef.current?.close()} />
        </div>
        {qr && qr.link === link && <img className="qr-dialog__qr" src={qr.url} width={280} height={280} alt={t('invite.qrAlt')} />}
        <div className="qr-dialog__bar">
          <p>{t('invite.dialogHint')}</p>
          <IconButton icon={isCopied ? IconCheck : IconCopy} variant="ghost" label={t('invite.copy')} onClick={() => void copyCode()} />
        </div>
        <span className="sr-only" role="status">
          {isCopied ? t('invite.copied') : ''}
        </span>
        {manual === code && (
          <input
            className="invite__manual"
            readOnly
            autoFocus
            value={code}
            aria-label={t('invite.codeLabel')}
            translate="no"
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
      </dialog>
    </section>
  )
}
