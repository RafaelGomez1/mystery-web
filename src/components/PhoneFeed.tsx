import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api, type PhoneEntry } from '../api/client'
import { errorMessage } from '../i18n'
import { IconPhone } from './Icons'

const PAGE = 100

function whoOf(entry: PhoneEntry, unknown: string): string {
  const who = entry.type === 'call' ? entry.caller : entry.sender
  return who.type === 'known' ? who.name : (who.label || unknown)
}

export function PhoneFeed({ investigationId }: { investigationId: string }) {
  const { t, i18n } = useTranslation()
  const phone = useQuery({
    queryKey: ['phone', investigationId],
    queryFn: async () => {
      // The API serves at most 100 entries per page: keep reading after the last number we hold.
      const all: PhoneEntry[] = []
      for (;;) {
        const { entries } = await api.searchPhone(investigationId, all.at(-1)?.number ?? 0)
        all.push(...entries)
        if (entries.length < PAGE) return all
      }
    },
  })

  if (phone.isPending) return <p className="panel__muted">{t('phone.loading')}</p>
  if (phone.isError) {
    return (
      <div className="notice" role="alert">
        <span>{errorMessage(phone.error)}</span>
        <button type="button" className="btn btn--secondary" onClick={() => void phone.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    )
  }

  const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' })
  return (
    <div className="phone">
      <p className="panel__muted">{t('phone.intro')}</p>
      {phone.data.length === 0 ? (
        <p className="panel__muted">{t('phone.empty')}</p>
      ) : (
        <ol className="phone__feed">
          {[...phone.data].reverse().map((e) => {
            const name = whoOf(e, t('phone.unknown'))
            return (
              <li className={`bubble${e.type === 'call' ? ' bubble--call' : ''}`} key={e.number}>
                <p className="bubble__head">
                  <IconPhone size={18} />
                  <strong>{e.type === 'call' ? t('phone.call', { name }) : t('phone.message', { name })}</strong>
                </p>
                {e.type === 'call' && <audio controls preload="none" src={e.audioUrl} aria-label={t('phone.callAudio', { name })} />}
                {e.type === 'message' && e.content.type === 'text' && <p className="bubble__text">{e.content.text}</p>}
                {e.type === 'message' && e.content.type === 'voiceNote' && (
                  <audio controls preload="none" src={e.content.audioUrl} aria-label={t('phone.voiceAudio', { name })} />
                )}
                {e.type === 'message' && e.content.type === 'image' && <p className="panel__muted">{t('phone.image')}</p>}
                <p className="bubble__time">{t('phone.at', { time: time.format(new Date(e.receivedAt)) })}</p>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
