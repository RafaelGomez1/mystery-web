import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { callStatus, formatClock, whoOf, type PhoneCall, type PhoneStore, type Who } from './phoneModel'
import { PhIconBack, PhIconHandset, PhIconHangUp, PhIconMissed, PhoneAvatar, type PhoneCharacter } from './PhoneParts'
import { usePhoneAudio } from './usePhoneAudio'

const FAILED_HANG_UP_MS = 4_000

export function PhoneCalls({
  calls,
  store,
  characters,
  time,
  onBack,
  onOpenCall,
}: {
  calls: PhoneCall[]
  store: PhoneStore
  characters: PhoneCharacter[]
  time: (iso: string) => string
  onBack: () => void
  onOpenCall: (number: number) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="ph-app-view">
      <header className="ph-bar">
        <button type="button" className="ph-bar__back" onClick={onBack} data-ph-first aria-label={t('display.phone.back')}>
          <PhIconBack size="1.4em" />
        </button>
        <h2 className="ph-bar__title">{t('display.phone.appCalls')}</h2>
      </header>
      {calls.length === 0 ? (
        <p className="ph-empty">{t('display.phone.noCalls')}</p>
      ) : (
        <>
          <p className="ph-section">{t('display.phone.recents')}</p>
          <ul className="ph-list">
            {calls.map((c) => {
              const who = whoOf(c, t('display.phone.unknown'))
              const status = callStatus(store, c.number)
              return (
                <li key={c.number}>
                  <button type="button" className="ph-row" onClick={() => onOpenCall(c.number)} aria-label={t('display.phone.replay', { name: who.name })}>
                    <PhoneAvatar who={who} characters={characters} />
                    <span className="ph-row__body">
                      <span className="ph-row__top">
                        <strong className={`ph-row__name${status === 'missed' ? ' is-missed' : ''}`}>{who.name}</strong>
                        <span className="ph-row__time">{time(c.receivedAt)}</span>
                      </span>
                      <span className={`ph-row__line ph-status-line is-${status}`}>
                        {status === 'missed' && <PhIconMissed size="1.1em" />}
                        {t(`display.phone.status${status === 'answered' ? 'Answered' : status === 'missed' ? 'Missed' : 'Available'}`)}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

/**
 * One screen for a call: it rings (`incoming`), plays the recording once answered (`playing`) or replays it
 * from the recents (`replay`). A recording that cannot play ends a live call by itself after a moment, so the
 * queue never stalls behind it.
 */
export function PhoneCallScreen({
  call,
  mode,
  characters,
  onAnswer,
  onDecline,
  onEnd,
}: {
  call: PhoneCall
  mode: 'incoming' | 'playing' | 'replay'
  characters: PhoneCharacter[]
  onAnswer: () => void
  onDecline: () => void
  onEnd: () => void
}) {
  const { t } = useTranslation()
  const who: Who = whoOf(call, t('display.phone.unknown'))
  const incoming = mode === 'incoming'
  // A ringing phone is the moment of the room: OK on the remote answers without hunting for the button.
  const answerRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (incoming) answerRef.current?.focus({ preventScroll: true })
  }, [incoming])

  return (
    <div className="ph-call" data-mode={mode}>
      <div className="ph-call__who">
        <PhoneAvatar who={who} characters={characters} />
        <h2 className="ph-call__name">{who.name}</h2>
        <p className="ph-call__state" aria-live="polite">
          {incoming ? t('display.phone.incoming') : mode === 'playing' ? t('display.phone.inCall') : t('display.phone.replayTitle')}
        </p>
      </div>
      {incoming ? (
        <div className="ph-call__actions">
          <button type="button" className="ph-call__btn ph-call__btn--no" onClick={onDecline}>
            <PhIconHangUp size="1.5em" />
            <span>{t('display.phone.decline')}</span>
          </button>
          <button type="button" className="ph-call__btn ph-call__btn--yes" ref={answerRef} onClick={onAnswer} data-ph-first>
            <PhIconHandset size="1.5em" />
            <span>{t('display.phone.answer')}</span>
          </button>
        </div>
      ) : (
        <Playback call={call} mode={mode} onEnd={onEnd} />
      )}
    </div>
  )
}

function Playback({ call, mode, onEnd }: { call: PhoneCall; mode: 'playing' | 'replay'; onEnd: () => void }) {
  const { t } = useTranslation()
  const audio = usePhoneAudio(call.audioUrl)
  const { play, ended, failed } = audio

  // Answering (or opening the recording) is the gesture that starts it.
  useEffect(() => {
    play()
  }, [play])
  // A live call ends with its recording; a replay stays until Back.
  useEffect(() => {
    if (mode === 'playing' && ended) onEnd()
  }, [mode, ended, onEnd])
  useEffect(() => {
    if (mode !== 'playing' || !failed) return
    const id = window.setTimeout(onEnd, FAILED_HANG_UP_MS)
    return () => window.clearTimeout(id)
  }, [mode, failed, onEnd])

  return (
    <div className="ph-call__play">
      <p className="ph-call__clock">{formatClock(audio.elapsed)}</p>
      <div className="ph-call__track" role="progressbar" aria-label={t('display.phone.progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(audio.progress * 100)}>
        <span className="ph-call__fill" style={{ transform: `scaleX(${audio.progress})` }} />
      </div>
      {failed && (
        <p className="ph-call__error" role="alert">
          {t('display.phone.recordingFailed')}
        </p>
      )}
      <div className="ph-call__actions">
        <button type="button" className="ph-call__btn ph-call__btn--no" onClick={onEnd} data-ph-first>
          {mode === 'replay' ? <PhIconBack size="1.5em" /> : <PhIconHangUp size="1.5em" />}
          <span>{t(mode === 'replay' ? 'display.phone.back' : 'display.phone.hangUp')}</span>
        </button>
      </div>
    </div>
  )
}
