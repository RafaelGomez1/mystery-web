import cellDoor from './sounds/cell-door.mp3'
import crumple from './sounds/crumple.mp3'
import eraser from './sounds/eraser.mp3'
import key from './sounds/key.mp3'
import marker from './sounds/marker.mp3'
import message from './sounds/message.mp3'
import paper from './sounds/paper.mp3'
import pencil from './sounds/pencil.mp3'
import stamp from './sounds/stamp.mp3'
import ring from './sounds/ring.mp3'
import sting from './sounds/sting.mp3'
import tapePeel from './sounds/tape-peel.mp3'
import tapeRip from './sounds/tape-rip.mp3'
import tapeStretch from './sounds/tape-stretch.mp3'
import tear from './sounds/tear.mp3'
import thump from './sounds/thump.mp3'
import toss from './sounds/toss.mp3'
import wrong from './sounds/wrong.mp3'
import type { Cue } from './sound'

/** How loud a cue is in the room, as the RMS in dB of its loudest moment: verdicts, calls and messages, then tape and stamps, then pens and paper. */
const LEVEL = { main: -13, mid: -18, low: -26 }

export type Recording = {
  url: string
  level: keyof typeof LEVEL
  /** Where the sound begins and how much of it is usable, in seconds. */
  start: number
  length: number
  /** RMS of the loudest 20 ms, measured on the file: every recording is levelled from it. */
  peak: number
  /** Fade out, in seconds. */
  fade?: number
  /** Correction over the level, in dB. */
  trim?: number
  /** Boost above 900 Hz, in dB, for a sound too low for a TV's speakers. */
  shelf?: number
  rate?: number
  /** Writing lasts as long as its animation. `slice` starts anywhere in a long take; `repeat` plays a short one again and again. */
  fill?: 'slice' | 'repeat'
}

/** Sources and licences: `sounds/CREDITS.md`. */
export const RECORDINGS: Partial<Record<Cue, Recording>> = {
  wrong: { url: wrong, level: 'main', start: 0.025, length: 1.5, peak: 0.52, fade: 0.7 },
  cellDoor: { url: cellDoor, level: 'main', start: 0.087, length: 2.85, peak: 0.107 },
  sting: { url: sting, level: 'main', start: 0.091, length: 1.63, peak: 0.36, fade: 1.4 },
  // One buzz of a phone on a table; `sound.startRing` repeats it.
  ring: { url: ring, level: 'main', start: 0.13, length: 1.62, peak: 0.0606, shelf: 9 },
  message: { url: message, level: 'main', start: 0.023, length: 0.84, peak: 0.175, trim: -2 },
  stamp: { url: stamp, level: 'mid', start: 0.097, length: 0.55, peak: 0.404, fade: 0.3 },
  tapeRip: { url: tapeRip, level: 'mid', start: 0.055, length: 0.45, peak: 0.21 },
  tapePeel: { url: tapePeel, level: 'mid', start: 0.055, length: 1.27, peak: 0.248, fade: 0.2 },
  tapeStretch: { url: tapeStretch, level: 'mid', start: 0.086, length: 0.4, peak: 0.321, fade: 0.1 },
  // One thump, two weights: a strip slapped on, and the wide one landing.
  tapeSlap: { url: thump, level: 'mid', start: 0.077, length: 0.25, peak: 0.631, fade: 0.12, rate: 1.35, trim: -4 },
  tapeThud: { url: thump, level: 'mid', start: 0.077, length: 0.68, peak: 0.631, rate: 0.75, trim: 3 },
  tear: { url: tear, level: 'mid', start: 0.083, length: 0.69, peak: 0.2, fade: 0.2 },
  marker: { url: marker, level: 'low', start: 0.033, length: 5.9, peak: 0.0138, fade: 0.08, fill: 'slice' },
  pencil: { url: pencil, level: 'low', start: 0.025, length: 1.14, peak: 0.0183, fade: 0.04, fill: 'repeat' },
  rub: { url: eraser, level: 'low', start: 0.085, length: 3.85, peak: 0.231, fade: 0.08, fill: 'slice' },
  paper: { url: paper, level: 'low', start: 0.023, length: 0.6, peak: 0.0087, fade: 0.2 },
  crumple: { url: crumple, level: 'low', start: 0.089, length: 0.75, peak: 0.0245, fade: 0.2 },
  toss: { url: toss, level: 'low', start: 0.055, length: 0.45, peak: 0.107 },
  key: { url: key, level: 'low', start: 0.023, length: 0.26, peak: 0.342, trim: -9 },
}

/** The file that failed is asked for again by a later cue, but not more often than this. */
export const RETRY_MS = 30_000

/** Files are decoded at the rate of a TV's HDMI sound; a device on another rate resamples as it plays. */
const DECODE_RATE = 48_000

const ready = new Map<string, AudioBuffer>()
/** When each file last failed; `Infinity` while it is on its way. */
const asked = new Map<string, number>()
let loading: Promise<void> | null = null

async function load(url: string) {
  if (ready.has(url) || Date.now() - (asked.get(url) ?? -Infinity) < RETRY_MS) return
  asked.set(url, Infinity)
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(String(response.status))
    // An offline context decodes before any key press; a live one would have to wait for the sound to be unlocked.
    ready.set(url, await new OfflineAudioContext(1, 1, DECODE_RATE).decodeAudioData(await response.arrayBuffer()))
  } catch {
    // Offline, missing or unreadable: the cue falls back and asks again later.
    asked.set(url, Date.now())
  }
}

/**
 * Downloads and decodes every recording in the background: first the ones that carry news, then the rest. The code
 * screen starts it and the wall asks again, which joins the run in progress or only retries what failed.
 */
export function loadRecordings(): Promise<void> {
  loading ??= (async () => {
    const all = Object.values(RECORDINGS)
    await Promise.all(all.filter((r) => r.level === 'main').map((r) => load(r.url)))
    await Promise.all(all.map((r) => load(r.url)))
    loading = null
  })()
  return loading
}

/** For tests. */
export function forgetRecordings() {
  ready.clear()
  asked.clear()
  loading = null
}

function take(c: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, r: Recording, at: number, from: number, seconds: number, rate: number, level: number) {
  const src = c.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  // Writing longer than its take goes round it.
  if (r.fill === 'slice') {
    src.loop = true
    src.loopStart = r.start
    src.loopEnd = r.start + r.length
  }
  const gain = c.createGain()
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(level, at + 0.005)
  gain.gain.setValueAtTime(level, Math.max(at + 0.006, at + seconds - (r.fade ?? 0.02)))
  gain.gain.linearRampToValueAtTime(0, at + seconds)
  if (r.shelf) {
    const shelf = c.createBiquadFilter()
    shelf.type = 'highshelf'
    shelf.frequency.value = 900
    shelf.gain.value = r.shelf
    src.connect(shelf).connect(gain).connect(out)
  } else src.connect(gain).connect(out)
  src.start(at, from)
  src.stop(at + seconds + 0.02)
}

/** Plays the recording of a cue. False when it has none or it is not here yet, so the caller can fall back. */
export function playRecording(cue: Cue, c: BaseAudioContext, out: AudioNode, at: number, seconds?: number): boolean {
  const r = RECORDINGS[cue]
  if (!r) return false
  const buffer = ready.get(r.url)
  if (!buffer) {
    void load(r.url)
    return false
  }
  const level = 10 ** ((LEVEL[r.level] + (r.trim ?? 0)) / 20) / r.peak
  // The sounds heard all evening never repeat exactly; the verdicts always do.
  const rate = (r.rate ?? 1) * (r.level === 'main' ? 1 : 0.96 + Math.random() * 0.08)
  const usable = r.length / rate
  if (r.fill === 'repeat') {
    const total = seconds ?? usable
    for (let t = 0; t < total - 0.05; ) {
      const pass = 0.9 + Math.random() * 0.22
      const length = Math.min(r.length / pass, total - t)
      take(c, out, buffer, r, at + t, r.start, length, pass, level * (0.8 + Math.random() * 0.2))
      t += length + 0.03
    }
    return true
  }
  const slice = r.fill === 'slice'
  const length = slice ? (seconds ?? usable) : Math.min(seconds ?? usable, usable)
  take(c, out, buffer, r, at, r.start + (slice ? Math.random() * r.length : 0), length, rate, level)
  return true
}
