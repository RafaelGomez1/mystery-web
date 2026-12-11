import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { CurrentStage } from '../api/client'
import { useHintLog } from './useHintLog'

const stage = (number: number, hints: { id: string; number: number; text: string; revealed?: boolean }[]) =>
  ({ id: `s${number}`, number, title: 'Etapa', totalStages: 3, challenge: { type: 'question', text: '?' }, hints }) as unknown as CurrentStage

describe('useHintLog', () => {
  it('is undefined until the state is read', () => {
    const { result } = renderHook(() => useHintLog(undefined))
    expect(result.current).toBeUndefined()
  })

  it('holds the revealed hints that already have their text, and only those', () => {
    const { result } = renderHook(() =>
      useHintLog(stage(1, [{ id: 'a', number: 1, text: 'Uno', revealed: true }, { id: 'b', number: 2, text: 'Dos', revealed: false }, { id: 'c', number: 3, text: '', revealed: true }])),
    )
    expect(result.current?.map((h) => h.id)).toEqual(['a'])
  })

  it('keeps the hints of an earlier stage once the state moves on, and adds each hint once', () => {
    const { result, rerender } = renderHook(({ s }) => useHintLog(s), {
      initialProps: { s: stage(1, [{ id: 'a', number: 1, text: 'Uno', revealed: true }]) },
    })
    rerender({ s: stage(1, [{ id: 'a', number: 1, text: 'Uno', revealed: true }]) })
    rerender({ s: stage(2, [{ id: 'd', number: 1, text: 'Cuatro', revealed: true }]) })
    expect(result.current?.map((h) => [h.id, h.stageNumber])).toEqual([['a', 1], ['d', 2]])
  })
})
