import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type PhoneEntry } from '../api/client'
import { IconPhone } from '../components/Icons'

const PAGE = 100

function whoOf(entry: PhoneEntry, unknown: string): string {
  const who = entry.type === 'call' ? entry.caller : entry.sender
  return who.type === 'known' ? who.name : who.label || unknown
}

/**
 * The in-game phone, always on screen. Newest first and highlighted; a message buzzes and a call rings
 * in place. An entry only animates if it arrived live: entries held on load, and ones a reconnect
 * replays, just join the list. Audio comes in a later slice.
 */
export function PhoneDock({
  investigationId,
  liveSignal,
  open,
  onToggle,
}: {
  investigationId: string
  /** Counts live (not replayed) phone events seen on the stream. */
  liveSignal: number
  open: boolean
  onToggle: () => void
}) {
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

  // Dedupe on the phone entry number, not on the event. Fresh = new since the last read AND a live event came.
  const [fresh, setFresh] = useState<Set<number>>(new Set())
  const seen = useRef<{ max: number | null; signal: number }>({ max: null, signal: 0 })
  const data = phone.data
  useEffect(() => {
    if (!data) return
    const max = data.at(-1)?.number ?? 0
    const state = seen.current
    if (state.max !== null && max > state.max && liveSignal > state.signal) {
      const added = new Set(data.filter((e) => e.number > (state.max as number)).map((e) => e.number))
      setFresh(added)
    }
    state.max = max
    state.signal = liveSignal
  }, [data, liveSignal])
  useEffect(() => {
    if (fresh.size === 0) return
    const id = setTimeout(() => setFresh(new Set()), 4000)
    return () => clearTimeout(id)
  }, [fresh])

  const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' })
  const entries = [...(data ?? [])].reverse()

  return (
    <section className={`dock${open ? '' : ' is-closed'}`} aria-label={t('display.phone.region')}>
      <button type="button" className="dock__head" aria-expanded={open} onClick={onToggle}>
        <IconPhone size={26} />
        <span className="dock__title">{t('display.phone.title')}</span>
        <span className="dock__count" aria-hidden="true">
          {data?.length ?? 0}
        </span>
        <span className="sr-only">{open ? t('display.phone.hide') : t('display.phone.show')}</span>
      </button>
      {open && (
        <div className="dock__body">
          {phone.isPending && <p className="dock__muted">{t('display.phone.loading')}</p>}
          {phone.isError && <p className="dock__muted" role="alert">{t('display.phone.error')}</p>}
          {data && data.length === 0 && <p className="dock__muted">{t('display.phone.empty')}</p>}
          {data && data.length > 0 && (
            <ol className="dock__list" aria-live="polite" tabIndex={0} aria-label={t('display.phone.region')}>
              {entries.map((e, index) => {
                const name = whoOf(e, t('display.phone.unknown'))
                const isFresh = fresh.has(e.number)
                const cls = [
                  'dock-item',
                  index === 0 ? 'is-latest' : '',
                  isFresh ? (e.type === 'call' ? 'is-ring' : 'is-buzz') : '',
                ]
                  .filter(Boolean)
                  .join(' ')
                return (
                  <li className={cls} key={e.number}>
                    <p className="dock-item__head">
                      <strong>{e.type === 'call' ? t('display.phone.callFrom', { name }) : t('display.phone.messageFrom', { name })}</strong>
                      {index === 0 && <span className="dock-item__new">{t('display.phone.new')}</span>}
                    </p>
                    {e.type === 'call' && isFresh && <p className="dock-item__text">{t('display.phone.ringing')}</p>}
                    {e.type === 'message' && e.content.type === 'text' && <p className="dock-item__text">{e.content.text}</p>}
                    {e.type === 'message' && e.content.type === 'voiceNote' && (
                      <p className="dock-item__text">{t('display.phone.voiceFrom', { name })}</p>
                    )}
                    {e.type === 'message' && e.content.type === 'image' && <p className="dock-item__text">{t('display.phone.image')}</p>}
                    <p className="dock-item__time">{t('display.phone.at', { time: time.format(new Date(e.receivedAt)) })}</p>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  )
}
