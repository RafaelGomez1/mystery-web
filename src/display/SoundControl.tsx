import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconMute, IconSound } from '../components/Icons'
import { sound, useSound } from './sound'

/** Mute and the three volume layers, remembered on this device. Every cue also has a visual twin. */
export function SoundControl() {
  const { t } = useTranslation()
  const s = useSound()
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const locked = !s.unlocked && !s.muted
  const silent = s.muted || !s.unlocked
  const Icon = silent ? IconMute : IconSound
  const state = s.muted ? t('display.sound.mutedState') : !s.unlocked ? t('display.sound.lockedState') : ''

  const slider = (key: 'ambience' | 'cues' | 'voice') => (
    <label className="sound__row" key={key}>
      <span>{t(`display.sound.${key}`)}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={10}
        value={Math.round(s[key] * 100)}
        onChange={(e) => sound.set({ [key]: Number(e.target.value) / 100 })}
      />
    </label>
  )

  return (
    <div className="sound">
      <button
        type="button"
        className={`sound__button${locked ? ' is-locked' : ''}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          // The press is the gesture browsers wait for: it also brings sound back after "Seguir sin sonido".
          sound.unlock()
          setOpen((v) => !v)
        }}
      >
        <Icon size={24} />
        <span className="sr-only">{silent ? t('display.sound.silent') : t('display.sound.control')}</span>
        {state && <span className="sr-only">{state}</span>}
      </button>
      {open && (
        <div className="sound__panel" id={panelId} role="group" aria-label={t('display.sound.panel')}>
          <label className="sound__row sound__row--switch">
            <span>{t('display.sound.mute')}</span>
            <input type="checkbox" role="switch" checked={s.muted} onChange={(e) => {
              if (!e.target.checked) sound.unlock()
              sound.set({ muted: e.target.checked })
            }} />
          </label>
          {slider('ambience')}
          {slider('cues')}
          {slider('voice')}
        </div>
      )}
    </div>
  )
}
