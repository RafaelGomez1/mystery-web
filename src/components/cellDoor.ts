import { sleep } from '../display/motion'
import card from './cell/card.webp'
import door from './cell/door.webp'
import brass from './cell/plate-brass.webp'
import enamel from './cell/plate-enamel.webp'

/** The cell door, lit, worn and shadowed into images. Baked by `docs/mockups/display/celda-render.html`. */
export const CELL = { card, door, brass, enamel }

/**
 * The culprit's reveal: dark, a lamp on the cell (with one dip as it strikes), then the rest of the room. Cuts until
 * the last fade, so a TV that drops frames shows the same thing.
 */
export type CellLight = 'dark' | 'lamp' | 'dip' | 'room'

/** The lamp alone on the cell, then the room coming up (its fade is `--room` in finale.css). */
const LAMP_MS = { wall: 1000, phone: 600 }
const ROOM_MS = 600

export async function strikeLamp(show: (light: CellLight) => void, scale: keyof typeof LAMP_MS, signal: AbortSignal) {
  const beats: [CellLight, number][] = [
    ['lamp', 70],
    ['dip', 60],
    ['lamp', LAMP_MS[scale]],
    ['room', ROOM_MS],
  ]
  for (const [light, ms] of beats) {
    if (signal.aborted) return
    show(light)
    await sleep(ms, signal)
  }
}

// Kept, so the browser does not drop the decoded images before the lamp comes on.
let images: HTMLImageElement[] = []
let loading: Promise<void> | null = null

/** Downloads and decodes the door ahead of its moment. Never fails: without it the print is shown bare. */
export function loadCell(): Promise<void> {
  loading ??= Promise.all(
    Object.values(CELL).map(async (src) => {
      const image = new Image()
      image.src = src
      images.push(image)
      await image.decode()
    }),
  ).then(
    () => {},
    () => {
      images = []
      loading = null
    },
  )
  return loading
}

/** Waits for the door, but never holds the reveal for longer than `ms`. */
export const cellReady = (ms: number, signal: AbortSignal) => Promise.race([loadCell(), sleep(ms, signal)])
