import { useState } from 'react'
import type { CurrentStage } from '../api/client'
import type { ChiefHint } from './phoneModel'

/**
 * Every hint the wall has seen revealed, across stages: the state only holds the current stage's hints, and the
 * Comisario's thread keeps the earlier ones. Undefined until the state is read, so the first read is not mistaken
 * for a live arrival. A hint joins the log once its text is in the state.
 */
export function useHintLog(stage: CurrentStage | undefined): ChiefHint[] | undefined {
  const [log, setLog] = useState<ChiefHint[]>([])
  if (!stage) return undefined
  const known = new Set(log.map((h) => h.id))
  const added = (stage.hints ?? []).filter((h) => h.revealed && h.text && !known.has(h.id))
  if (added.length > 0) {
    const receivedAt = new Date().toISOString()
    setLog([...log, ...added.map((h) => ({ id: h.id, stageNumber: stage.number, number: h.number, text: h.text, receivedAt }))])
  }
  return log
}
