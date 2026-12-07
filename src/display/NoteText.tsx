import { useEffect, useState } from 'react'
import type { Phase } from './noteStage'

/** A new note waits for the post-it to land before the pen starts. */
export const DROP_MS = 380
const TICK_MS = 40

/**
 * A note's handwriting. At rest it is just the text. While a note is being written it types itself in;
 * while it is being rewritten the old words are crossed out first. The typed text is hidden from assistive
 * technology: the full words are always there for it, and the desk announces the change once.
 */
export function NoteText({ text, phase, reduced }: { text: string; phase?: Phase; reduced: boolean }) {
  const writing = phase !== undefined && !reduced && phase.kind !== 'remove'
  const [count, setCount] = useState(writing ? 0 : text.length)
  const [stage, setStage] = useState<'scratch' | 'type'>(writing && phase.kind === 'edit' ? 'scratch' : 'type')

  useEffect(() => {
    if (!writing) return
    const wait = phase.kind === 'add' ? DROP_MS : phase.ms * 0.4
    const per = Math.max(1, Math.ceil(text.length / Math.max(1, phase.typeMs / TICK_MS)))
    let at = 0
    let interval: ReturnType<typeof setInterval> | undefined
    const start = setTimeout(() => {
      setStage('type')
      interval = setInterval(() => {
        at = Math.min(text.length, at + per)
        setCount(at)
        if (at >= text.length) clearInterval(interval)
      }, TICK_MS)
    }, wait)
    return () => {
      clearTimeout(start)
      clearInterval(interval)
    }
  }, [writing, phase, text])

  if (writing && stage === 'scratch' && phase.oldText !== undefined) {
    return (
      <>
        <s className="dk-scratched" aria-hidden="true">
          {phase.oldText}
        </s>
        <span className="sr-only">{text}</span>
      </>
    )
  }
  if (!writing || count >= text.length) return <>{text}</>
  return (
    <>
      <span aria-hidden="true">
        {text.slice(0, count)}
        <span className="dk-unwritten">{text.slice(count)}</span>
      </span>
      <span className="sr-only">{text}</span>
    </>
  )
}
