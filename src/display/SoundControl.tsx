import { useTranslation } from 'react-i18next'
import { IconMute, IconSound } from '../components/Icons'
import { sound, useSound } from './sound'

/**
 * One switch for the wall's sound, remembered on this device. Pressing it while sound is waiting for its first
 * gesture (after "Seguir sin sonido") unlocks it and turns it on in the same press. Every cue has a visual twin.
 */
export function SoundControl() {
  const { t } = useTranslation()
  const s = useSound()
  const on = s.unlocked && !s.muted
  const locked = !s.unlocked && !s.muted
  const Icon = on ? IconSound : IconMute
  const state = s.muted ? t('display.sound.mutedState') : !s.unlocked ? t('display.sound.lockedState') : ''

  return (
    <button
      type="button"
      className={`sound__button${locked ? ' is-locked' : ''}`}
      aria-pressed={on}
      onClick={() => {
        // The press is the gesture browsers wait for.
        if (on) {
          sound.set({ muted: true })
          return
        }
        sound.unlock()
        sound.set({ muted: false })
      }}
    >
      <Icon size={24} />
      <span className="sr-only">{t('display.sound.control')}</span>
      {state && <span className="sr-only">{state}</span>}
    </button>
  )
}
