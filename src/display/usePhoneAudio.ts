import { useCallback, useEffect, useRef, useState } from 'react'
import { sound, useSound } from './sound'

export type PhoneAudio = {
  playing: boolean
  ended: boolean
  failed: boolean
  /** 0 to 1; 0 while the length is not known. */
  progress: number
  /** Seconds played so far. */
  elapsed: number
  play: () => void
  pause: () => void
}

// One recording at a time: starting another silences the one that was playing.
let active: HTMLAudioElement | null = null

/** A voice note or a call recording is playing right now (the phone must not lie down under it). */
export function phoneAudioPlaying(): boolean {
  return Boolean(active && !active.paused && !active.ended)
}

/** Silences whatever was playing, sets the voice volume and starts this recording. */
function start(audio: HTMLAudioElement): Promise<void> | void {
  if (active && active !== audio) active.pause()
  active = audio
  audio.volume = sound.voiceVolume()
  return audio.play()
}

/**
 * Plays a recording (voice note or call) from its signed URL. Volume follows the
 * mute switch (`sound.voiceVolume`). A recording that cannot play reports `failed` instead of throwing,
 * so the screen can say so and move on.
 */
export function usePhoneAudio(url: string | undefined): PhoneAudio {
  const ref = useRef<HTMLAudioElement | null>(null)
  const [state, setState] = useState({ playing: false, ended: false, failed: false, progress: 0, elapsed: 0 })
  // Muting (or un-muting) applies to a recording that is already playing, not only to the next one.
  const { muted, unlocked } = useSound()
  useEffect(() => {
    if (ref.current) ref.current.volume = sound.voiceVolume()
  }, [muted, unlocked])

  useEffect(
    () => () => {
      const audio = ref.current
      if (!audio) return
      audio.pause()
      if (active === audio) active = null
    },
    [],
  )

  const play = useCallback(() => {
    if (!url) {
      setState((s) => ({ ...s, failed: true, playing: false }))
      return
    }
    let audio = ref.current
    if (!audio) {
      audio = new Audio(url)
      ref.current = audio
      audio.addEventListener('timeupdate', () => {
        const a = ref.current as HTMLAudioElement
        const known = Number.isFinite(a.duration) && a.duration > 0
        setState((s) => ({ ...s, elapsed: a.currentTime, progress: known ? Math.min(1, a.currentTime / a.duration) : 0 }))
      })
      audio.addEventListener('ended', () => setState((s) => ({ ...s, playing: false, ended: true, progress: 1 })))
      audio.addEventListener('error', () => setState((s) => ({ ...s, playing: false, failed: true })))
    }
    setState((s) => ({ ...s, ended: false, failed: false }))
    Promise.resolve(start(audio)).then(
      () => setState((s) => (s.failed ? s : { ...s, playing: true })),
      () => setState((s) => ({ ...s, playing: false, failed: true })),
    )
  }, [url])

  const pause = useCallback(() => {
    ref.current?.pause()
    setState((s) => ({ ...s, playing: false }))
  }, [])

  return { ...state, play, pause }
}
