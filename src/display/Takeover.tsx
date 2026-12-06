import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { InvestigationState } from '../api/client'
import { takeoverMs, type TakeoverKind } from './displayModel'

type Content = { label: string; body: string; stamp: string }

function content(
  kind: TakeoverKind,
  t: TFunction,
  hint: { number: number; text: string } | undefined,
  solution: string | undefined,
  left: number | undefined,
): Content {
  switch (kind) {
    case 'hint':
      return { label: hint ? t('display.takeover.hint', { n: hint.number }) : t('hints.title'), body: hint?.text ?? '', stamp: '' }
    case 'solution':
      return { label: t('display.takeover.solution'), body: solution ?? '', stamp: '' }
    case 'wrong':
      return {
        label: '',
        stamp: t('display.takeover.wrong'),
        body: left === undefined ? '' : left > 0 ? t('display.takeover.wrongLeft', { count: left }) : t('display.takeover.wrongNone'),
      }
    case 'solved':
      return { label: '', stamp: t('display.takeover.solved'), body: t('display.takeover.solvedText') }
  }
}

/** For a few seconds the room's attention goes to one thing: a hint, the solution or an accusation. */
export function Takeover({ kind, state, onDismiss }: { kind: TakeoverKind; state?: InvestigationState; onDismiss: () => void }) {
  const { t } = useTranslation()
  const close = useRef<HTMLButtonElement>(null)
  const stage = state?.currentStage
  const hints = (stage?.hints ?? []).filter((h) => h.revealed)
  const hint = hints.at(-1)
  const left = state?.accusationAttemptsLeft

  const { label, body, stamp } = content(kind, t, hint, stage?.solution, left)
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
        {stamp && <p className="stamp">{stamp}</p>}
        {body && <p className="takeover__text">{body}</p>}
        <button ref={close} type="button" className="btn btn--secondary takeover__close" onClick={onDismiss}>
          {t('display.takeover.dismiss')}
        </button>
        <span className="takeover__timer" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />
      </div>
    </div>
  )
}
