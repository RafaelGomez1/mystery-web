import { useMutation } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type InviteCode } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { errorMessage } from '../i18n'
import { HelpTip } from './HelpTip'
import { IconButton } from './IconButton'
import { IconCheck, IconCopy, IconRotate } from './Icons'
import { formatCountdown, joinLink } from './inviteUtils'

export function InvitePanel({ investigationId }: { investigationId: string }) {
  const { t } = useTranslation()
  const { getTokens } = useLeadAuth()
  const [invite, setInvite] = useState<InviteCode>()
  const [now, setNow] = useState(() => Date.now())
  const [qr, setQr] = useState<{ link: string; url: string }>()

  const issue = useMutation({
    mutationFn: async () => api.issueInviteCode((await getTokens()).accessToken, investigationId),
    onSuccess: (issued) => {
      // Reset the clock together with the code so the first frame never shows a stale countdown.
      setNow(Date.now())
      setInvite(issued)
    },
  })

  const expiresAt = invite?.expiresAt
  useEffect(() => {
    if (!expiresAt) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [expiresAt])
  const secondsLeft = expiresAt ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000)) : 0
  const expired = Boolean(invite) && secondsLeft === 0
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

  const active = Boolean(invite) && !expired
  const isCopied = Boolean(code) && copied === code
  return (
    <section className="invite" aria-labelledby="invite-title">
      <div className="invite__head">
        <h3 className="invite__title" id="invite-title">
          {t('invite.title')}
        </h3>
        <HelpTip label={t('invite.helpLabel')}>
          <p>{t('invite.hint')}</p>
        </HelpTip>
      </div>

      {active && (
        <div className="invite__card">
          {qr && qr.link === link && <img className="invite__qr" src={qr.url} width={280} height={280} alt={t('invite.qrAlt')} />}
          <div className="invite__bar">
            <p className="invite__timer" role="timer" aria-live="off">
              {t('invite.expiresIn', { time: formatCountdown(secondsLeft) })}
            </p>
            <IconButton
              icon={isCopied ? IconCheck : IconCopy}
              variant="ghost"
              label={t('invite.copy')}
              onClick={() => void copyCode()}
            />
            <IconButton
              icon={IconRotate}
              variant="ghost"
              label={issue.isPending ? t('invite.issuing') : t('invite.renew')}
              disabled={issue.isPending}
              onClick={() => issue.mutate()}
            />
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
        <button type="button" className="btn btn--primary" onClick={() => issue.mutate()} disabled={issue.isPending}>
          {issue.isPending ? t('invite.issuing') : expired ? t('invite.renew') : t('invite.issue')}
        </button>
      )}
    </section>
  )
}
