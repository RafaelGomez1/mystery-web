import { useSyncExternalStore } from 'react'
import { forgetRecordings, loadRecordings, playRecording } from './recordings'

/**
 * One-shot cues. Most are short CC0 recordings (`recordings.ts`); the rest are synthesized here with Web Audio.
 * `marker` and `pencil` write a note on the board or in the notebook, `rub` is the eraser, `crumple` and `toss` belong to a
 * removed note, `message` is the phone's text tone. The `tape*` cues voice the barrier tape of the stage, solution and
 * accusation moments: pulled taut, torn, peeled off, slapped on, and the wide strip landing. The finale has its own: the
 * print lifted off the board, a red string snapping taut, the lamp failing, a spotlight coming on, the sting of an unsolved
 * case, and the typewriter keys of the report. The arrival has the teleprinter's hammering and its paper torn off.
 * The call ringtone is a loop: see `sound.startRing`.
 */
export type Cue =
  | 'paper'
  | 'stamp'
  | 'wrong'
  | 'solved'
  | 'message'
  | 'marker'
  | 'pencil'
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
// Everything the wall plays goes through one gain, so muting cuts what is already sounding.
let bus: GainNode | null = null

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

function output(c: AudioContext): GainNode {
  if (bus) return bus
  // Cues overlap in the finale: the limiter keeps the sum from clipping.
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -4
  limiter.ratio.value = 20
  limiter.attack.value = 0.002
  bus = c.createGain()
  bus.connect(limiter).connect(c.destination)
  return bus
}

/** A quick fade instead of a click, then the node is let go. */
function fadeOut(c: AudioContext, node: GainNode) {
  node.gain.setTargetAtTime(0, c.currentTime, 0.03)
  window.setTimeout(() => node.disconnect(), 300)
}

/** Cuts whatever is sounding; the next cue gets a fresh bus. */
function silence() {
  if (ctx && bus) fadeOut(ctx, bus)
  bus = null
}

/** A gain for one synthesized sound. */
function voice(c: AudioContext): GainNode {
  const gain = c.createGain()
  gain.gain.value = CUES_GAIN
  gain.connect(output(c))
  return gain
}

/** A short pitched blip: the building block of the phone tones. */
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

/**
 * The synthesized cues. `wrong`, `solved`, `sting` and `message` also have a recording and are its stand-in while it is
 * not loaded: a verdict or a message is never silent. The other recorded cues just stay quiet.
 */
const RECIPES: Partial<Record<Cue, { length: number; make: Recipe }>> = {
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
  // The culprit's print pulled off the felt: a soft rising whoosh.
  lift: {
    length: 0.5,
    make: (c, o, t) => {
      burst(c, o, t, 0.45, 0.12, 900, 0.7, 'lowpass')
      glide(c, o, 180, 320, t, 0.4, 0.04, 'triangle')
    },
  },
  // A string snapping taut: a short plucked twang, under the "Fue" of a solved case.
  string: { length: 0.45, make: (c, o, t) => { glide(c, o, 210, 196, t, 0.42, 0.09, 'triangle'); burst(c, o, t, 0.03, 0.15, 2400, 1.4) } },
  // Under the recorded flicker: the dark settling in low.
  lampOut: { length: 2.4, make: (c, o, t) => { glide(c, o, 70, 38, t + 0.72, 1.6, 0.35) } },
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
  /** Gets the recordings ready in the background, before sound is even on. Nothing waits for them. */
  preload() {
    if ('OfflineAudioContext' in window) void loadRecordings()
  },
  unlock() {
    unlocked = true
    // The unlocking tap is the user gesture that lets the context run.
    void context()?.resume?.()
    emit()
  },
  set(patch: Partial<SoundSettings>) {
    settings = { ...settings, ...patch }
    if (settings.muted) silence()
    try {
      localStorage.setItem(KEY, JSON.stringify(settings))
    } catch {
      /* storage can be unavailable: the setting just does not persist */
    }
    emit()
  },
  /** Plays a cue; `seconds` stretches writing, rubbing and peeling to the length of their animation. */
  play(cue: Cue, seconds?: number) {
    if (!audible()) return
    const c = context()
    if (!c) return
    try {
      const at = c.currentTime + 0.01
      const recorded = playRecording(cue, c, output(c), at, seconds)
      const recipe = RECIPES[cue]
      // The lamp is the one cue made of both.
      if (recipe && (!recorded || cue === 'lampOut')) recipe.make(c, voice(c), at, seconds ?? recipe.length)
    } catch {
      /* a failing synth never breaks the wall */
    }
  },
  /** Rings until the returned function is called, which also cuts the burst that is sounding. Silent while muted. */
  startRing(): () => void {
    let ringing: GainNode | null = null
    const cycle = () => {
      if (!audible()) return
      const c = context()
      if (!c) return
      try {
        ringing = voice(c)
        ringCycle(c, ringing, c.currentTime + 0.01)
      } catch {
        /* see play */
      }
    }
    cycle()
    const timer = window.setInterval(cycle, RING_EVERY_MS)
    return () => {
      window.clearInterval(timer)
      if (ctx && ringing) fadeOut(ctx, ringing)
    }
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
    bus = null
    forgetRecordings()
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

/** The in-world sound for an event, if it has one. Each cue has a visual twin on screen. The phone plays its own ring and the desk voices its own notes (marker, pencil, rub, paper, crumple) when their animation plays. */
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
