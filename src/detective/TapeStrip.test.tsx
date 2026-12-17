import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentStage } from '../api/client'
import { STRIP_MS, STRIP_OUT_MS, STRIP_READY_MS, TapeStrip } from './TapeStrip'

const stage = (over: Partial<CurrentStage> = {}): CurrentStage => ({
  id: 's3',
  number: 3,
  title: 'The Accusation',
  totalStages: 3,
  isLastStage: true,
  challenge: { type: 'question', text: '¿Quién fue?' },
  ...over,
})

describe('TapeStrip', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('waits for the new stage, then names it, and is pulled off after about 3 seconds', () => {
    const onDone = vi.fn()
    const { rerender, container } = render(<TapeStrip kind="unlock" stage={stage({ id: 's2' })} fromStageId="s2" onDone={onDone} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<TapeStrip kind="unlock" stage={stage()} fromStageId="s2" onDone={onDone} />)
    expect(screen.getByText('Etapa 3 desbloqueada')).toBeInTheDocument()
    expect(screen.getByText('The Accusation')).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(STRIP_MS))
    expect(container.querySelector('.dstrip')).toHaveClass('is-out')
    expect(onDone).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(STRIP_OUT_MS))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('shows a plain line when the new stage is not read in time', () => {
    render(<TapeStrip kind="unlock" stage={stage()} fromStageId="s3" onDone={() => undefined} />)
    act(() => void vi.advanceTimersByTime(STRIP_READY_MS))
    expect(screen.getByText('Nueva etapa desbloqueada')).toBeInTheDocument()
  })

  it('for a solution says where to read it, never what it is, and a tap pulls it off sooner', () => {
    const onDone = vi.fn()
    const { container } = render(<TapeStrip kind="solution" stage={stage({ solution: 'secreto' })} onDone={onDone} />)
    expect(screen.getByText('Solución revelada')).toBeInTheDocument()
    expect(screen.getByText('Está en el expediente')).toBeInTheDocument()
    expect(screen.queryByText('secreto')).not.toBeInTheDocument()
    fireEvent.click(container.querySelector('.dstrip') as Element)
    act(() => void vi.advanceTimersByTime(STRIP_OUT_MS))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
