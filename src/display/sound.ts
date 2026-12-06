import { useSyncExternalStore } from 'react'

export type Cue = 'pin' | 'paper' | 'wax' | 'stamp' | 'buzz' | 'ring'
export type SoundSettings = { muted: boolean; ambience: number; cues: number; voice: number }
export type SoundSnapshot = SoundSettings & { unlocked: boolean }

const KEY = 'mystery.sound'
const DEFAULTS: SoundSettings = { muted: false, ambience: 0, cues: 0.8, voice: 1 }

function clamp(n: unknown, fallback: number): number {
  return typeof n === 'number' && n >= 0 && n <= 1 ? n : fallback
}

function load(): SoundSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>
    return {
      muted: raw.muted === true,
      ambience: clamp(raw.ambience, DEFAULTS.ambience),
      cues: clamp(raw.cues, DEFAULTS.cues),
      voice: clamp(raw.voice, DEFAULTS.voice),
    }
  } catch {
    return { ...DEFAULTS }
  }
}

let settings = load()
// Browsers block autoplay: sound stays locked until a tap or key on this page load.
let unlocked = false
let snapshot: SoundSnapshot = { ...settings, unlocked }
const listeners = new Set<() => void>()
const missing = new Set<Cue>()

function emit() {
  snapshot = { ...settings, unlocked }
  listeners.forEach((l) => l())
}

/** Cue assets are optional: a file that is missing or cannot play is skipped, silently. */
export const sound = {
  unlock() {
    unlocked = true
    emit()
  },
  set(patch: Partial<SoundSettings>) {
    settings = { ...settings, ...patch }
    try {
      localStorage.setItem(KEY, JSON.stringify(settings))
    } catch {
      /* storage can be unavailable: the setting just does not persist */
    }
    emit()
  },
  play(cue: Cue) {
    if (!unlocked || settings.muted || settings.cues === 0 || missing.has(cue)) return
    try {
      const audio = new Audio(`/sounds/${cue}.mp3`)
      audio.volume = settings.cues
      audio.addEventListener('error', () => missing.add(cue), { once: true })
      void audio.play().catch(() => missing.add(cue))
    } catch {
      missing.add(cue)
    }
  },
  /** For tests. */
  reset() {
    settings = { ...DEFAULTS }
    unlocked = false
    missing.clear()
    emit()
  },
}

export function useSound(): SoundSnapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => snapshot,
  )
}

/** The in-world sound for an event, if it has one. Each cue has a visual twin on screen. */
export function cueFor(type: string): Cue | undefined {
  switch (type) {
    case 'board.noteAdded':
      return 'pin'
    case 'board.noteEdited':
    case 'stage.unlocked':
    case 'stage.solutionRevealed':
      return 'paper'
    case 'stage.hintRevealed':
      return 'wax'
    case 'phone.messageReceived':
      return 'buzz'
    case 'phone.callReceived':
      return 'ring'
    case 'accusation.failed':
    case 'accusation.attemptsExhausted':
    case 'accusation.succeeded':
      return 'stamp'
    default:
      return undefined
  }
}
