import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { standardKey } from './remoteKeys'
import { sound } from './sound'

const NAVIGATION_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift', 'Control', 'Alt', 'Meta'])

/**
 * Last step of joining: browsers block autoplay, so the wall asks for one tap or key before it can
 * make any sound. Any key turns it on; the second button carries on in silence.
 */
export function SoundGate({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const primary = useRef<HTMLButtonElement>(null)
  // The key listener must outlive re-renders: DisplayLive re-renders while a key event is still being dispatched,
  // and a listener removed and re-added mid-dispatch never sees that key. So it reads the latest callback from a ref.
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  const turnOn = () => {
    sound.unlock()
    onDone()
  }

  useEffect(() => {
    primary.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      // A key under a TV's own name is dispatched again under the standard one: answer that one.
      if (standardKey(event)) return
      if (NAVIGATION_KEYS.has(event.key) || event.metaKey || event.ctrlKey || event.altKey) return
      // Back leaves the question without turning anything on.
      if (event.key === 'Escape' || event.key === 'Backspace') {
        event.preventDefault()
        done.current()
        return
      }
      // Enter or Space on "continue without sound" means exactly that.
      if (event.target instanceof HTMLElement && event.target.dataset.silent && (event.key === 'Enter' || event.key === ' ')) return
      event.preventDefault()
      sound.unlock()
      done.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="gate" role="dialog" aria-modal="true" aria-labelledby="gate-title" aria-describedby="gate-text">
      <div className="gate__card">
        <p className="gate__label">{t('display.sound.gateLabel')}</p>
        <h1 className="gate__title" id="gate-title">
          {t('display.sound.gateTitle')}
        </h1>
        <p className="gate__text" id="gate-text">
          {t('display.sound.gateText')}
        </p>
        <div className="gate__actions">
          <button ref={primary} type="button" className="btn btn--primary" onClick={turnOn}>
            {t('display.sound.on')}
          </button>
          <button type="button" className="btn btn--secondary" data-silent="true" onClick={onDone}>
            {t('display.sound.off')}
          </button>
        </div>
      </div>
    </div>
  )
}
