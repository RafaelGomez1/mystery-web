import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { FinaleKind } from '../accusation/finaleModel'
import type { Character } from '../api/client'
import { cellReady, strikeLamp, type CellLight } from '../components/cellDoor'
import { cue, useChoreography } from './choreography'
import { sleep } from './motion'

type Props = {
  kind: FinaleKind
  culprit: Pick<Character, 'name'>
  /** The grid gives way to the end board, behind the black. */
  onSwap: () => void
  /** The room comes up: the board's words and the report may start. */
  onLit: () => void
  onDone: () => void
}

/** When the latch hits, from the start of the `cellDoor` recording: the lamp comes on with it. */
const SLAM_MS = 1280

/**
 * The end of the case on the wall, played once, live, before the end board where the report is read: a film title card,
 * then a cell. The wall cuts to black, "Fue", the name; the name goes out and in the dark a cell door rolls and slams.
 * On the slam a lamp shows the culprit already behind bars, and the rest of the board comes up. Only cuts until that
 * last fade, for TVs with weak graphics: nothing moves, nothing is measured, and the end board is built behind the
 * black. Solved and unsolved share it; the unsolved one has a sting under the name, and the name without brass.
 * Reduced motion: no moment, only the sound and the board.
 */
export function FinaleMoment({ kind, culprit, onSwap, onLit, onDone }: Props) {
  const { t } = useTranslation()
  const [step, setStep] = useState<'it' | 'name' | CellLight>('dark')
  const solved = kind === 'solved'

  useChoreography(async (signal, reduced) => {
    if (reduced) {
      cue(solved ? 'cellDoor' : 'sting', signal)
      onSwap()
      return
    }
    cue('lift', signal)
    // The black is on screen before the wall behind it changes.
    await sleep(100, signal)
    if (signal.aborted) return
    onSwap()
    await sleep(810, signal)
    if (signal.aborted) return
    setStep('it')
    for (let i = 0; i < 6; i++) cue('string', signal, i * 75)
    await sleep(500, signal)
    if (signal.aborted) return
    setStep('name')
    cue('stamp', signal)
    if (!solved) cue('sting', signal, 200)
    await sleep(1600, signal)
    await cellReady(1000, signal)
    if (signal.aborted) return
    setStep('dark')
    await sleep(200, signal)
    cue('cellDoor', signal)
    await sleep(SLAM_MS, signal)
    await strikeLamp(
      (light) => {
        setStep(light)
        if (light === 'room') onLit()
      },
      'wall',
      signal,
    )
  }, onDone, 'finale')

  // The longest word always fits the width; a long full name wraps and steps down to fit the height.
  const word = Math.max(...culprit.name.split(/\s+/).map((w) => w.length), 1)
  return (
    <div className={`finale-title cell-light finale-title--${kind}`} data-step={step} data-size={culprit.name.length > 22 ? 'sm' : undefined} style={{ '--word': word } as CSSProperties}>
      <p className="finale-title__card" aria-hidden="true">
        <span className="finale-title__it">{t('finale.it')}</span>
        <span className="finale-title__name">{culprit.name}</span>
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {t(solved ? 'finale.announceSolved' : 'finale.announceUnsolved', { name: culprit.name })}
      </p>
    </div>
  )
}
