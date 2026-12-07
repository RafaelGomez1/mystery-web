import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Character } from '../api/client'
import { vibrate } from '../accusation/vibrate'
import { IconPeople } from '../components/Icons'
import type { Outcome } from './detectiveModel'

const SHOW_MS = 6000

/** A few seconds on one thing: the stamp of the accusation. It dismisses itself and never blocks the case. */
export function OutcomeSheet({ outcome, accused, onDismiss }: { outcome: Outcome; accused?: Character; onDismiss: () => void }) {
  const { t } = useTranslation()
  const close = useRef<HTMLButtonElement>(null)
  const wrong = outcome.kind === 'wrong'

  useEffect(() => {
    vibrate(wrong ? 'wrong' : 'solved')
  }, [wrong])

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    close.current?.focus()
    return () => {
      if (before?.isConnected) before.focus()
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(onDismiss, SHOW_MS)
    return () => clearTimeout(timer)
  }, [outcome, onDismiss])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDismiss()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDismiss])

  return (
    <div className="outcome" role="status" aria-live="polite">
      <div className="notebook outcome__sheet">
        <p className={`dstamp ${wrong ? 'dstamp--wrong' : 'dstamp--ok'}`}>{t(wrong ? 'detective.outcome.wrong' : 'detective.outcome.solved')}</p>
        {accused && (
          <div className="outcome__who">
            <span className="outcome__photo">{accused.imageUrl ? <img src={accused.imageUrl} alt="" width={200} height={260} /> : <IconPeople size={40} />}</span>
            <span className="outcome__name">{accused.name}</span>
          </div>
        )}
        <p className="outcome__text">
          {wrong ? (accused ? t('detective.outcome.wrongText', { name: accused.name }) : t('detective.outcome.wrongTextAnon')) : t('detective.outcome.solvedText')}
        </p>
        <button ref={close} type="button" className="btn btn--secondary outcome__close" onClick={onDismiss}>
          {t('common.close')}
        </button>
      </div>
    </div>
  )
}
