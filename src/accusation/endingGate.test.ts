import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvestigationState } from '../api/client'
import { holdEnding } from './endingGate'

const ID = 'inv-1'
const state = (patch: Partial<InvestigationState>) => ({ status: 'ONGOING', accusationStartedAt: '2026-01-01T00:00:00Z', ...patch }) as InvestigationState

describe('holdEnding', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const read = (before: InvestigationState | undefined, next: InvestigationState) => {
    const client = new QueryClient()
    if (before) client.setQueryData(['investigation', ID], before)
    const done = vi.fn()
    void holdEnding(client, ID, next).then(done)
    return done
  }

  it.each([
    ['solved', 1, 4_700],
    ['exhausted', 0, 5_800],
  ])('holds a %s ending that arrives on screen', async (_, accusationAttemptsLeft, ms) => {
    const done = read(state({}), state({ status: 'FINISHED', accusationAttemptsLeft }))
    await vi.advanceTimersByTimeAsync(ms - 1)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toHaveBeenCalled()
  })

  it.each([
    ['a reload', undefined, state({ status: 'FINISHED' })],
    ['a state still ongoing', state({}), state({})],
    ['a case closed before any accusation', state({ accusationStartedAt: undefined }), state({ status: 'FINISHED', accusationStartedAt: undefined })],
  ])('does not hold %s', async (_, before, next) => {
    const done = read(before, next)
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toHaveBeenCalled()
  })
})
