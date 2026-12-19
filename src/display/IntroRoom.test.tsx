import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberResponse } from '../api/client'
import { IntroWaiting, NEWCOMER_MS } from './IntroRoom'

const member = (id: string, role: MemberResponse['role'], name?: string) => ({ id, investigationId: 'i', role, name, registeredAt: 'x' }) as MemberResponse

describe('IntroWaiting newcomers', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const room = (members?: MemberResponse[]) => <IntroWaiting title="Caso" members={members} stream="open" covered={false} />

  it('marks only who arrives after the first read, and only for a few seconds', () => {
    const first = [member('l', 'LEAD'), member('a', 'DETECTIVE', 'Zorro')]
    const { rerender } = render(room(first))
    expect(screen.queryByText('Recién llegado')).not.toBeInTheDocument()
    rerender(room([...first, member('b', 'DETECTIVE', 'Lince')]))
    expect(screen.getByText('Recién llegado')).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(NEWCOMER_MS + 10))
    expect(screen.queryByText('Recién llegado')).not.toBeInTheDocument()
    expect(screen.getByText('Lince')).toBeInTheDocument()
  })

  it('shows no list until the members are read, and stops its timers when it goes', () => {
    const { rerender, unmount } = render(room(undefined))
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    rerender(room([member('l', 'LEAD')]))
    rerender(room([member('l', 'LEAD'), member('b', 'DETECTIVE', 'Lince')]))
    unmount()
    expect(() => vi.advanceTimersByTime(NEWCOMER_MS)).not.toThrow()
  })
})
