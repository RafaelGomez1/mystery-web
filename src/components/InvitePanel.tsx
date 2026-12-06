import { useMutation } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type InviteCode } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { errorMessage } from '../i18n'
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

  return (
    <section className="invite" aria-labelledby="invite-title">
      <h3 className="invite__title" id="invite-title">
        {t('invite.title')}
      </h3>
      <p className="invite__hint">{t('invite.hint')}</p>

      {invite && !expired && (
        <div className="invite__card">
          {qr && qr.link === link && <img className="invite__qr" src={qr.url} width={280} height={280} alt={t('invite.qrAlt')} />}
          <p className="invite__timer" role="timer" aria-live="off">
            {t('invite.expiresIn', { time: formatCountdown(secondsLeft) })}
          </p>
          <p className="invite__link">
            <span className="invite__link-label">{t('invite.link')}</span>
            <span className="invite__link-url" translate="no">
              {link}
            </span>
          </p>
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
      <button
        type="button"
        className={`btn ${invite && !expired ? 'btn--secondary' : 'btn--primary'}`}
        onClick={() => issue.mutate()}
        disabled={issue.isPending}
      >
        {issue.isPending ? t('invite.issuing') : invite ? t('invite.renew') : t('invite.issue')}
      </button>
      {invite && !expired && <p className="invite__hint">{t('invite.renewHint')}</p>}
    </section>
  )
}
