import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CurrentStage } from '../api/client'
import { Tape } from '../components/Tape'

/** How long the strip stays, and how long it takes to be pulled off. */
export const STRIP_MS = 3200
export const STRIP_OUT_MS = 320
/** The new stage is read after the event; past this the strip shows without its number. */
export const STRIP_READY_MS = 1500

export type StripKind = 'unlock' | 'solution'

type Props = {
  kind: StripKind
  stage?: CurrentStage
  /** For an unlock: the stage shown when the event came. The strip waits (a little) for the next one. */
  fromStageId?: string
  onDone: () => void
}

/**
 * The phone's echo of a moment on the shared screen: one strip of barrier tape across the top for about 3 s. A tap
 * pulls it off sooner. It never says the solution (a detective does not receive it), only where to look. The
 * stream's status region announces the event; the strip is decorative.
 */
export function TapeStrip({ kind, stage, fromStageId, onDone }: Props) {
  const { t } = useTranslation()
  const arrived = kind === 'unlock' && stage !== undefined && stage.id !== fromStageId
  const [waited, setWaited] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const ready = kind === 'solution' || arrived || waited

  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => setWaited(true), STRIP_READY_MS)
    return () => clearTimeout(timer)
  }, [ready])

  useEffect(() => {
    if (!ready || leaving) return
    const timer = setTimeout(() => setLeaving(true), STRIP_MS)
    return () => clearTimeout(timer)
  }, [ready, leaving])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onDone, STRIP_OUT_MS)
    return () => clearTimeout(timer)
  }, [leaving, onDone])

  if (!ready) return null
  const title =
    kind === 'solution' ? t('detective.strip.solution') : arrived && stage ? t('detective.strip.unlock', { number: stage.number }) : t('detective.strip.unlockGeneric')
  const line = kind === 'solution' ? t('detective.strip.lookUp') : arrived ? stage?.title : undefined

  return (
    <div className={`dstrip${leaving ? ' is-out' : ''}`} aria-hidden="true" onClick={() => setLeaving(true)}>
      <Tape className="dstrip__tape">
        <p className="dstrip__msg">
          <strong>{title}</strong>
          {line && <small>{line}</small>}
        </p>
      </Tape>
    </div>
  )
}
