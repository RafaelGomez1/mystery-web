import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { previewText, type PhoneMessage, type Thread } from './phoneModel'
import { PhIconBack, PhIconImage, PhIconPause, PhIconPlay, PhoneAvatar, type PhoneCharacter } from './PhoneParts'
import { usePhoneAudio } from './usePhoneAudio'

type Props = {
  threads: Thread[]
  /** Key of the open conversation, or null for the list. */
  open: string | null
  characters: PhoneCharacter[]
  time: (iso: string) => string
  onOpen: (key: string) => void
  onBack: () => void
}

export function PhoneMessages({ threads, open, characters, time, onOpen, onBack }: Props) {
  const { t } = useTranslation()
  const thread = open === null ? undefined : threads.find((th) => th.key === open)
  if (thread) return <ThreadView thread={thread} characters={characters} time={time} onBack={onBack} />

  return (
    <div className="ph-app-view">
      <header className="ph-bar">
        <button type="button" className="ph-bar__back" onClick={onBack} data-ph-first aria-label={t('display.phone.back')}>
          <PhIconBack size="1.4em" />
        </button>
        <h2 className="ph-bar__title">{t('display.phone.appMessages')}</h2>
      </header>
      {threads.length === 0 ? (
        <p className="ph-empty">{t('display.phone.noMessages')}</p>
      ) : (
        <ul className="ph-list">
          {threads.map((th) => (
            <li key={th.key}>
              <button type="button" className="ph-row" onClick={() => onOpen(th.key)}>
                <PhoneAvatar who={th.who} characters={characters} />
                <span className="ph-row__body">
                  <span className="ph-row__top">
                    <strong className="ph-row__name">{th.who.name}</strong>
                    <span className="ph-row__time">{time(th.last.receivedAt)}</span>
                  </span>
                  <span className="ph-row__line">{previewText(th, t)}</span>
                </span>
                {th.unread > 0 && (
                  <>
                    <span className="ph-dot" aria-hidden="true" />
                    <span className="sr-only">{t('display.phone.badgeUnread', { count: th.unread })}</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ThreadView({ thread, characters, time, onBack }: { thread: Thread; characters: PhoneCharacter[]; time: Props['time']; onBack: () => void }) {
  const { t } = useTranslation()
  const list = useRef<HTMLOListElement>(null)
  const count = thread.messages.length
  // The newest message is always in view, also when one arrives while the conversation is open.
  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
  }, [count])

  return (
    <div className="ph-app-view">
      <header className="ph-bar">
        <button type="button" className="ph-bar__back" onClick={onBack} data-ph-first aria-label={t('display.phone.back')}>
          <PhIconBack size="1.4em" />
        </button>
        <PhoneAvatar who={thread.who} characters={characters} />
        <h2 className="ph-bar__title">{thread.who.name}</h2>
      </header>
      <ol className="ph-thread" ref={list} aria-label={t('display.phone.thread', { name: thread.who.name })}>
        {thread.messages.map((m) => (
          <li key={m.number} className="ph-bubble">
            <Content message={m} name={thread.who.name} />
            <span className="ph-bubble__time">{time(m.receivedAt)}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Content({ message, name }: { message: PhoneMessage; name: string }) {
  const { t } = useTranslation()
  const c = message.content
  if (c.type === 'text') return <p className="ph-bubble__text">{c.text}</p>
  if (c.type === 'voiceNote') return <VoiceNote url={c.audioUrl} name={name} />
  return (
    <div className="ph-image" role="img" aria-label={t('display.phone.image')}>
      <PhIconImage size="2.4em" />
      <span>{t('display.phone.imageUnavailable')}</span>
    </div>
  )
}

function VoiceNote({ url, name }: { url: string; name: string }) {
  const { t } = useTranslation()
  const audio = usePhoneAudio(url)
  return (
    <div className="ph-voice">
      <button
        type="button"
        className="ph-voice__button"
        onClick={audio.playing ? audio.pause : audio.play}
        aria-label={t(audio.playing ? 'display.phone.pauseVoice' : 'display.phone.playVoice', { name })}
      >
        {audio.playing ? <PhIconPause size="1.3em" /> : <PhIconPlay size="1.3em" />}
      </button>
      <span className="ph-voice__track" role="progressbar" aria-label={t('display.phone.voiceNote')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(audio.progress * 100)}>
        <span className="ph-voice__fill" style={{ transform: `scaleX(${audio.progress})` }} />
      </span>
      {audio.failed && <span className="ph-voice__error">{t('display.phone.recordingFailed')}</span>}
    </div>
  )
}
