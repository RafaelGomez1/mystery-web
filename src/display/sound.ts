import { useSyncExternalStore } from 'react'

/**
 * One-shot cues, all synthesized with Web Audio (no asset files, nothing to license or ship).
 * `pen` scratches while a note is written, `rub` while the eraser works, `crumple` and `toss` belong to a removed note,
 * `message` is the phone's text tone. The `tape*` cues voice the barrier tape of the stage, solution and accusation moments:
 * pulled taut, torn, peeled off, slapped on, and the wide strip landing. The finale has its own: the print lifted off the
 * board, a red string snapping taut, the lamp failing, a spotlight coming on, the low sting of an unsolved case, and the
 * typewriter keys of the report. The arrival has the teleprinter's hammering and its paper torn off. The call ringtone is
 * a loop: see `sound.startRing`.
 */
export type Cue =
  | 'pin'
  | 'paper'
  | 'stamp'
  | 'wrong'
  | 'solved'
  | 'message'
  | 'pen'
  | 'rub'
  | 'crumple'
  | 'toss'
  | 'tapeStretch'
  | 'tapeRip'
  | 'tapePeel'
  | 'tapeSlap'
  | 'tapeThud'
  | 'lift'
  | 'string'
  | 'lampOut'
  | 'spotlight'
  | 'sting'
  | 'key'
  | 'teletype'
  | 'tear'
export type SoundSettings = { muted: boolean }
export type SoundSnapshot = SoundSettings & { unlocked: boolean }

const KEY = 'mystery.sound'
const DEFAULTS: SoundSettings = { muted: false }
/** Fixed levels: the wall has one switch, not a mixer. */
const CUES_GAIN = 0.8
const VOICE_VOLUME = 1

function load(): SoundSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>
    return { muted: raw.muted === true }
  } catch {
    return { ...DEFAULTS }
  }
}

let settings = load()
// Browsers block autoplay: sound stays locked until a tap or key on this page load.
let unlocked = false
let snapshot: SoundSnapshot = { ...settings, unlocked }
const listeners = new Set<() => void>()
let ctx: AudioContext | null = null

function emit() {
  snapshot = { ...settings, unlocked }
  listeners.forEach((l) => l())
}

function audible(): boolean {
  return unlocked && !settings.muted
}

function context(): AudioContext | null {
  if (ctx) return ctx
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
    return ctx
  } catch {
    return null
  }
}

/** A short pitched blip: the building block of the phone tones and the pin. */
function tone(c: AudioContext, out: AudioNode, freq: number, at: number, length: number, level: number, type: OscillatorType = 'sine') {
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(level, at + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(out)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buffer = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seconds)), c.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

/** Filtered noise with a gain envelope: paper, scratches and crumples. */
function burst(c: AudioContext, out: AudioNode, at: number, length: number, level: number, freq: number, q = 0.8, type: BiquadFilterType = 'bandpass') {
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c, length + 0.05)
  const filter = c.createBiquadFilter()
  filter.type = type
  filter.frequency.value = freq
  filter.Q.value = q
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(level, at + Math.min(0.02, length / 3))
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  src.connect(filter).connect(gain).connect(out)
  src.start(at)
  src.stop(at + length + 0.05)
}

type Recipe = (c: AudioContext, out: AudioNode, at: number, length: number) => void

/** A pitch glide: the rubbery squeak of tape pulled taut, the drop of a thud. */
function glide(c: AudioContext, out: AudioNode, from: number, to: number, at: number, length: number, level: number, type: OscillatorType = 'sine') {
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + length)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(level, at + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(out)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

/** Adhesive letting go: many tiny clicks over `length`, thickest in the middle. */
function crackle(c: AudioContext, out: AudioNode, at: number, length: number, count: number, level: number, freq: number) {
  for (let i = 0; i < count; i++) {
    const p = i / count
    const swell = 0.4 + 0.6 * Math.sin(p * Math.PI)
    burst(c, out, at + length * p + (Math.random() * length) / count, 0.008 + Math.random() * 0.014, level * swell * (0.5 + Math.random() * 0.5), freq * (0.8 + Math.random() * 0.5), 1.6)
  }
}

const RECIPES: Record<Cue, { length: number; make: Recipe }> = {
  // A pin pressed into felt: a dull tick and a tiny bright click.
  pin: { length: 0.2, make: (c, o, t) => { tone(c, o, 180, t, 0.09, 0.7, 'triangle'); tone(c, o, 2400, t, 0.03, 0.25, 'square') } },
  paper: { length: 0.35, make: (c, o, t) => { burst(c, o, t, 0.3, 0.5, 3200, 0.6) } },
  stamp: { length: 0.35, make: (c, o, t) => { tone(c, o, 90, t, 0.3, 0.9, 'sine'); burst(c, o, t, 0.12, 0.5, 400) } },
  // A wrong accusation: the rubber stamp lands, then two dull notes fall. Heavy, not a buzzer.
  wrong: {
    length: 0.9,
    make: (c, o, t) => {
      tone(c, o, 90, t, 0.3, 0.9, 'sine')
      burst(c, o, t, 0.12, 0.5, 400)
      tone(c, o, 196, t + 0.18, 0.35, 0.45, 'triangle')
      tone(c, o, 147, t + 0.42, 0.5, 0.45, 'triangle')
    },
  },
  // The case is solved: a short rising brass-like figure that ends on a held chord. Under two seconds.
  solved: {
    length: 1.9,
    make: (c, o, t) => {
      for (const [i, f] of [523, 659, 784].entries()) {
        tone(c, o, f, t + i * 0.14, 0.3, 0.4, 'sawtooth')
        tone(c, o, f / 2, t + i * 0.14, 0.3, 0.3, 'triangle')
      }
      for (const f of [1047, 784, 659]) tone(c, o, f, t + 0.46, 1.3, 0.35, 'sawtooth')
      tone(c, o, 262, t + 0.46, 1.3, 0.5, 'triangle')
      tone(c, o, 90, t, 0.25, 0.7, 'sine')
    },
  },
  // Two soft rising notes, clearly a text tone and not an alarm.
  message: { length: 0.6, make: (c, o, t) => { tone(c, o, 880, t, 0.18, 0.5); tone(c, o, 1320, t + 0.14, 0.3, 0.5) } },
  // The pen: short bandpass scratches, uneven on purpose, for the whole `length`.
  pen: {
    length: 1.4,
    make: (c, o, t, length) => {
      let at = t
      while (at < t + length - 0.05) {
        const stroke = 0.06 + Math.random() * 0.08
        burst(c, o, at, stroke, 0.18 + Math.random() * 0.12, 4200 + Math.random() * 1800, 2.2)
        at += stroke + 0.03 + Math.random() * 0.06
      }
    },
  },
  // The eraser: soft, low strokes back and forth, about seven a second, for the whole `length`.
  rub: {
    length: 1,
    make: (c, o, t, length) => {
      for (let at = t; at < t + length - 0.05; at += 1 / 7) burst(c, o, at, 0.1, 0.16 + Math.random() * 0.06, 900 + Math.random() * 500, 0.9)
    },
  },
  crumple: {
    length: 0.7,
    make: (c, o, t) => {
      for (let i = 0; i < 7; i++) burst(c, o, t + i * 0.08 + Math.random() * 0.03, 0.07, 0.35, 2000 + Math.random() * 3000, 1.2)
    },
  },
  toss: { length: 0.4, make: (c, o, t) => { burst(c, o, t, 0.25, 0.3, 700, 0.5, 'lowpass'); tone(c, o, 120, t + 0.28, 0.1, 0.5, 'triangle') } },
  // Tape pulled across and snapping taut: a rising hiss and a short rubbery squeak.
  tapeStretch: { length: 0.35, make: (c, o, t) => { burst(c, o, t, 0.32, 0.18, 1800, 1.2); glide(c, o, 340, 560, t + 0.04, 0.22, 0.06, 'triangle') } },
  // Tape torn through: a fast dense crackle over a short tearing body.
  tapeRip: { length: 0.3, make: (c, o, t) => { crackle(c, o, t, 0.26, 26, 0.55, 3200); burst(c, o, t, 0.24, 0.3, 1700, 0.7) } },
  // Tape peeled off a sheet: a slower crackle for the whole `length`.
  tapePeel: { length: 0.62, make: (c, o, t, length) => { crackle(c, o, t, length, Math.round(length * 70), 0.32, 3800); burst(c, o, t, length, 0.05, 5000, 0.5, 'highpass') } },
  // A strip slapped onto the wall: a dull smack and a few sticky clicks.
  tapeSlap: { length: 0.15, make: (c, o, t) => { glide(c, o, 150, 80, t, 0.13, 0.55); burst(c, o, t, 0.06, 0.4, 1400, 0.6, 'lowpass'); crackle(c, o, t + 0.01, 0.05, 5, 0.2, 3000) } },
  // The wide accusation strip landing: heavy and low.
  tapeThud: { length: 0.36, make: (c, o, t) => { glide(c, o, 110, 48, t, 0.34, 0.9); burst(c, o, t, 0.12, 0.55, 900, 0.6, 'lowpass'); crackle(c, o, t + 0.02, 0.09, 8, 0.25, 2800) } },
  // The culprit's print pulled off the felt: a soft rising whoosh.
  lift: {
    length: 0.5,
    make: (c, o, t) => {
      burst(c, o, t, 0.45, 0.12, 900, 0.7, 'lowpass')
      glide(c, o, 180, 320, t, 0.4, 0.04, 'triangle')
    },
  },
  // A red string snapping taut onto the tack: a short plucked twang.
  string: { length: 0.45, make: (c, o, t) => { glide(c, o, 210, 196, t, 0.42, 0.09, 'triangle'); burst(c, o, t, 0.03, 0.15, 2400, 1.4) } },
  // The lamp buzzing and failing, the switch, and the dark settling in low.
  lampOut: {
    length: 2.4,
    make: (c, o, t) => {
      for (const d of [0, 0.18, 0.3, 0.52]) tone(c, o, 100, t + d, 0.09, 0.05, 'square')
      burst(c, o, t + 0.7, 0.04, 0.5, 3000, 0.5, 'highpass')
      glide(c, o, 70, 38, t + 0.72, 1.6, 0.35)
    },
  },
  // A theatre light thrown on: a low clunk and its hum.
  spotlight: { length: 1.4, make: (c, o, t) => { burst(c, o, t, 0.08, 0.6, 300, 0.6, 'lowpass'); tone(c, o, 60, t, 1.3, 0.05, 'sawtooth') } },
  // An unsolved case: two low notes a semitone apart, held. No fanfare.
  sting: {
    length: 1.9,
    make: (c, o, t) => {
      glide(c, o, 110, 104, t, 1.8, 0.14, 'sawtooth')
      glide(c, o, 116.5, 110, t, 1.8, 0.12, 'sawtooth')
    },
  },
  // One typewriter key.
  key: { length: 0.03, make: (c, o, t) => { burst(c, o, t, 0.018, 0.12 + Math.random() * 0.06, 2200 + Math.random() * 900, 2) } },
  // The teleprinter typing a line: fast, even hammer strikes with a dull mechanical thump, for the whole `length`.
  teletype: {
    length: 0.4,
    make: (c, o, t, length) => {
      for (let at = t; at < t + length - 0.02; at += 0.034 + Math.random() * 0.012) {
        burst(c, o, at, 0.014, 0.14 + Math.random() * 0.06, 1500 + Math.random() * 700, 1.6)
        tone(c, o, 95, at, 0.02, 0.05, 'square')
      }
    },
  },
  // The message torn off along the platen: a short, papery rip.
  tear: { length: 0.32, make: (c, o, t) => { crackle(c, o, t, 0.28, 18, 0.35, 2200); burst(c, o, t, 0.26, 0.28, 1300, 0.7) } },
}

/** The call: a two-burst electronic ring, once per cycle. */
function ringCycle(c: AudioContext, out: AudioNode, at: number) {
  for (const offset of [0, 0.22, 0.44, 0.66]) {
    tone(c, out, 1046, at + offset, 0.14, 0.45, 'square')
    tone(c, out, 784, at + offset, 0.14, 0.3, 'square')
  }
}
const RING_EVERY_MS = 2400

export const sound = {
  unlock() {
    unlocked = true
    // The unlocking tap is the user gesture that lets the context run.
    void context()?.resume?.()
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
  /** Plays a cue; `seconds` stretches the pen scratch to the length of the writing. */
  play(cue: Cue, seconds?: number) {
    if (!audible()) return
    const c = context()
    if (!c) return
    try {
      const recipe = RECIPES[cue]
      const master = c.createGain()
      master.gain.value = CUES_GAIN
      master.connect(c.destination)
      recipe.make(c, master, c.currentTime + 0.01, seconds ?? recipe.length)
    } catch {
      /* a failing synth never breaks the wall */
    }
  },
  /** Rings until the returned function is called. Silent while muted; mute applies at once to the next cycle. */
  startRing(): () => void {
    const cycle = () => {
      if (!audible()) return
      const c = context()
      if (!c) return
      try {
        const master = c.createGain()
        master.gain.value = CUES_GAIN
        master.connect(c.destination)
        ringCycle(c, master, c.currentTime + 0.01)
      } catch {
        /* see play */
      }
    }
    cycle()
    const timer = window.setInterval(cycle, RING_EVERY_MS)
    return () => window.clearInterval(timer)
  },
  /** Volume for recorded voices (calls, voice notes): follows the mute switch. */
  voiceVolume(): number {
    return !unlocked || settings.muted ? 0 : VOICE_VOLUME
  },
  /** For tests. */
  reset() {
    settings = { ...DEFAULTS }
    unlocked = false
    ctx = null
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

/** The in-world sound for an event, if it has one. Each cue has a visual twin on screen. The phone plays its own ring and the desk voices its own notes (pen, rub, paper, crumple) when their animation plays. */
export function cueFor(type: string): Cue | undefined {
  switch (type) {
    // A stage unlocked, a solution revealed and the accusation opening voice their tape when their moment plays.
    // A hint is a text from the Comisario: it sounds like any other message.
    case 'stage.hintRevealed':
    case 'phone.messageReceived':
      return 'message'
    case 'accusation.failed':
    case 'accusation.attemptsExhausted':
      return 'wrong'
    // A solved case is voiced by its finale, when the stamp lands.
    default:
      return undefined
  }
}
