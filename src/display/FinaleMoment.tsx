import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { FinaleKind } from '../accusation/finaleModel'
import type { Character } from '../api/client'
import { cue, useChoreography } from './choreography'
import { sleep } from './motion'

type Props = {
  kind: FinaleKind
  culprit: Pick<Character, 'name'>
  /** The grid gives way to the end board, behind the black. */
  onSwap: () => void
  onDone: () => void
}

/**
 * The end of the case on the wall, played once, live, before the end board where the report is read: a film title card.
 * The wall cuts to black, "Fue", the name, and it cuts back to the end board, where the stamp lands on the print
 * (finale.css). Only cuts, for TVs with weak graphics: nothing moves, nothing is measured, and the end board is built
 * behind the black. Solved and unsolved share it; the unsolved one has the sting for the fanfare and a name without
 * brass. Reduced motion: no moment, only the sound and the board.
 */
export function FinaleMoment({ kind, culprit, onSwap, onDone }: Props) {
  const { t } = useTranslation()
  const [step, setStep] = useState<'dark' | 'it' | 'name'>('dark')
  const solved = kind === 'solved'

  useChoreography(async (signal, reduced) => {
    const verdict = solved ? 'solved' : 'sting'
    if (reduced) {
      cue(verdict, signal)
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
    cue(verdict, signal, 560)
    // The tape coming off the scene: only a solved case is released.
    if (solved) cue('tapePeel', signal, 1060)
    await sleep(2280, signal)
    cue('lift', signal)
    await sleep(40, signal)
  }, onDone)

  // The longest word always fits the width; a long full name wraps and steps down to fit the height.
  const word = Math.max(...culprit.name.split(/\s+/).map((w) => w.length), 1)
  return (
    <div className={`finale-title finale-title--${kind}`} data-step={step} data-size={culprit.name.length > 22 ? 'sm' : undefined} style={{ '--word': word } as CSSProperties}>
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
