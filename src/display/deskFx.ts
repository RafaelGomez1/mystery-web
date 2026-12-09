import { createContext, useContext, type RefObject } from 'react'
import type { Fx } from './noteMotion'

/**
 * What the note animations draw on besides the notes themselves: a layer on the board for the pad, the canvas the
 * crumpled paper is drawn on, the basket, and the three tools. Provided by the desk; a notebook rendered on its
 * own gets empty refs and simply writes without tools.
 */
export type DeskFx = {
  layer: RefObject<HTMLDivElement | null>
  canvas: RefObject<HTMLCanvasElement | null>
  bin: RefObject<HTMLDivElement | null>
  marker: RefObject<HTMLDivElement | null>
  pencil: RefObject<HTMLDivElement | null>
  eraser: RefObject<HTMLDivElement | null>
}

const none = { current: null }
export const DeskFxContext = createContext<DeskFx>({ layer: none, canvas: none, bin: none, marker: none, pencil: none, eraser: none })
export const useDeskFx = () => useContext(DeskFxContext)

/** The fx elements as they are now, for a job that is starting. */
export function fxNow(fx: DeskFx): Fx {
  return { layer: fx.layer.current, canvas: fx.canvas.current, bin: fx.bin.current, marker: fx.marker.current, pencil: fx.pencil.current, eraser: fx.eraser.current }
}
