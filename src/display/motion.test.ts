import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { landed } from './motion'

const playing = (...finished: Promise<unknown>[]) => ({ getAnimations: () => finished.map((f) => ({ finished: f })) }) as unknown as Element

describe('landed', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  const settled = async (promise: Promise<void>, ms: number) => {
    const done = vi.fn()
    void promise.then(done)
    await vi.advanceTimersByTimeAsync(ms)
    return done.mock.calls.length === 1
  }

  it('waits for every animation to end on screen, a cancelled one included', async () => {
    let end = () => {}
    const slow = new Promise<void>((resolve) => (end = resolve))
    const wait = landed([playing(slow), playing(Promise.reject(new Error('cancelled')))], 1000, new AbortController().signal)
    expect(await settled(wait, 500)).toBe(false)
    end()
    expect(await settled(wait, 0)).toBe(true)
  })

  it('never waits past its limit, nor for what cannot be animated', async () => {
    const signal = new AbortController().signal
    expect(await settled(landed([playing(new Promise(() => {}))], 1000, signal), 1000)).toBe(true)
    expect(await settled(landed([null, {} as Element], 1000, signal), 0)).toBe(true)
  })
})
