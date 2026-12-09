import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { InvestigationState } from '../api/client'
import { takeoverMs, type TakeoverKind } from './displayModel'

type Content = { label: string; body: string }

function content(t: TFunction, hint: { number: number; text: string } | undefined): Content {
  return { label: hint ? t('display.takeover.hint', { n: hint.number }) : t('hints.title'), body: hint?.text ?? '' }
}

/** The event arrives before the refetch brings its text; past this the takeover is skipped. */
export const TAKEOVER_READY_MS = 1500

/**
 * For a few seconds the room's attention goes to a revealed hint (the solution has its own tape moment). The event
 * only says which hint (`hintNumber`), so nothing is shown until the state holds its text: never an empty sheet.
 */
export function Takeover({
  kind,
  state,
  hintNumber,
  onDismiss,
}: {
  kind: TakeoverKind
  state?: InvestigationState
  /** The hint the event announced. Without it the latest revealed hint is used. */
  hintNumber?: number
  onDismiss: () => void
}) {
  const stage = state?.currentStage
  const revealed = (stage?.hints ?? []).filter((h) => h.revealed)
  const hint = hintNumber === undefined ? revealed.at(-1) : revealed.find((h) => h.number === hintNumber)
  const ready = Boolean(hint?.text)

  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => {
      console.warn(`Takeover skipped: the ${kind} text did not arrive in ${TAKEOVER_READY_MS} ms`)
      onDismiss()
    }, TAKEOVER_READY_MS)
    return () => clearTimeout(timer)
  }, [ready, kind, onDismiss])

  return ready ? <TakeoverSheet kind={kind} hint={hint} onDismiss={onDismiss} /> : null
}

function TakeoverSheet({
  kind,
  hint,
  onDismiss,
}: {
  kind: TakeoverKind
  hint?: { number: number; text: string }
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const close = useRef<HTMLButtonElement>(null)
  const { label, body } = content(t, hint)
  const ms = takeoverMs(kind, body)

  // The takeover owns focus while it is up (OK on a remote dismisses it) and hands it back after.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    close.current?.focus()
    return () => {
      if (before?.isConnected) before.focus()
    }
  }, [])

  // Long hints stay longer; a new hint while one is showing restarts the clock.
  useEffect(() => {
    const timer = setTimeout(onDismiss, ms)
    return () => clearTimeout(timer)
  }, [ms, label, body, onDismiss])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault()
        onDismiss()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDismiss])

  return (
    <div className="takeover" role="status" aria-live="polite">
      <div className="takeover__sheet">
        {label && <p className="takeover__label">{label}</p>}
        {body && <p className="takeover__text">{body}</p>}
        <button ref={close} type="button" className="btn btn--secondary takeover__close" onClick={onDismiss}>
          {t('display.takeover.dismiss')}
        </button>
        <span className="takeover__timer" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />
      </div>
    </div>
  )
}
