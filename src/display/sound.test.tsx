import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cueFor, sound, useSound } from './sound'
import { SoundControl } from './SoundControl'
import { SoundGate } from './SoundGate'

/** A recording stand-in for Web Audio: every node is a chainable stub and we count what starts. */
let started: number
let contexts: number
function installAudio() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const node = (extra: object = {}) => {
    const n: Record<string, unknown> = { connect: vi.fn((to: unknown) => to ?? n), ...extra }
    return n
  }
  vi.stubGlobal(
    'AudioContext',
    class {
      currentTime = 0
      sampleRate = 8000
      destination = node()
      constructor() {
        contexts++
      }
      resume = vi.fn(() => Promise.resolve())
      createGain() { return node({ gain: param() }) }
      createOscillator() { return node({ frequency: param(), start: () => started++, stop: vi.fn() }) }
      createBiquadFilter() { return node({ frequency: param(), Q: param() }) }
      createBuffer(_c: number, length: number) { return { getChannelData: () => new Float32Array(length) } }
      createBufferSource() { return node({ start: () => started++, stop: vi.fn() }) }
    },
  )
}

beforeEach(() => {
  started = 0
  contexts = 0
  installAudio()
  sound.reset()
  localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('sound.play', () => {
  it('is silent until unlocked', () => {
    sound.play('pin')
    expect(started).toBe(0)
  })

  it.each(['pin', 'paper', 'stamp', 'wrong', 'solved', 'message', 'pen', 'crumple', 'toss', 'tapeStretch', 'tapeRip', 'tapePeel', 'tapeSlap', 'tapeThud', 'lift', 'string', 'lampOut', 'spotlight', 'sting', 'key'] as const)('synthesizes %s once unlocked', (cue) => {
    sound.unlock()
    sound.play(cue)
    expect(started).toBeGreaterThan(0)
    expect(contexts).toBe(1)
  })

  it('stretches the pen scratch to the writing time', () => {
    sound.unlock()
    sound.play('pen', 0.3)
    const short = started
    started = 0
    sound.play('pen', 2.5)
    expect(started).toBeGreaterThan(short)
  })

  it('does not play while muted', () => {
    sound.unlock()
    sound.set({ muted: true })
    sound.play('pin')
    expect(started).toBe(0)
    sound.set({ muted: false })
    sound.play('pin')
    expect(started).toBeGreaterThan(0)
  })

  it('does nothing, quietly, where Web Audio does not exist', () => {
    vi.stubGlobal('AudioContext', undefined)
    sound.unlock()
    expect(() => sound.play('pin')).not.toThrow()
    expect(() => sound.startRing()()).not.toThrow()
  })

  it('swallows a context that throws', () => {
    vi.stubGlobal('AudioContext', function () {
      throw new Error('no audio')
    })
    sound.unlock()
    expect(() => sound.play('stamp')).not.toThrow()
  })

  it('swallows a synth that fails midway', () => {
    sound.unlock()
    vi.stubGlobal('AudioContext', class {
      currentTime = 0
      destination = {}
      resume = vi.fn()
      createGain() { throw new Error('boom') }
    })
    sound.reset()
    sound.unlock()
    expect(() => sound.play('pin')).not.toThrow()
  })
})

describe('sound.startRing', () => {
  it('rings now and every cycle until stopped', () => {
    vi.useFakeTimers()
    sound.unlock()
    const stop = sound.startRing()
    const first = started
    expect(first).toBeGreaterThan(0)
    vi.advanceTimersByTime(2400)
    expect(started).toBeGreaterThan(first)
    stop()
    const after = started
    vi.advanceTimersByTime(10_000)
    expect(started).toBe(after)
  })

  it('stays silent while muted, and while locked', () => {
    vi.useFakeTimers()
    const stopLocked = sound.startRing()
    expect(started).toBe(0)
    stopLocked()
    sound.unlock()
    sound.set({ muted: true })
    const stop = sound.startRing()
    vi.advanceTimersByTime(5000)
    stop()
    expect(started).toBe(0)
  })

  it('survives a synth that fails mid-ring', () => {
    sound.unlock()
    vi.stubGlobal('AudioContext', class {
      currentTime = 0
      destination = {}
      resume = vi.fn()
      createGain() { throw new Error('boom') }
    })
    sound.reset()
    sound.unlock()
    expect(() => sound.startRing()()).not.toThrow()
  })
})

describe('sound.voiceVolume', () => {
  it('is zero while locked or muted, full otherwise', () => {
    expect(sound.voiceVolume()).toBe(0)
    sound.unlock()
    expect(sound.voiceVolume()).toBe(1)
    sound.set({ muted: true })
    expect(sound.voiceVolume()).toBe(0)
  })
})


describe('sound settings', () => {
  it('persist to localStorage and notify subscribers', () => {
    const seen: boolean[] = []
    function Probe() {
      seen.push(useSound().muted)
      return null
    }
    render(<Probe />)
    act(() => sound.set({ muted: true }))
    expect(seen.at(-1)).toBe(true)
    expect(JSON.parse(localStorage.getItem('mystery.sound') ?? '{}')).toEqual({ muted: true })
  })

  it('keeps working when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    expect(() => sound.set({ muted: true })).not.toThrow()
    spy.mockRestore()
  })

  it('loads the saved mute choice and ignores the old volume settings, on a fresh module', async () => {
    localStorage.setItem('mystery.sound', JSON.stringify({ muted: true, ambience: 0.5, cues: 7, voice: 'x' }))
    vi.resetModules()
    const fresh = await import('./sound')
    const snapshot = renderSnapshot(fresh)
    expect(snapshot).toEqual({ muted: true, unlocked: false })
  })

  it('falls back to defaults on corrupt storage', async () => {
    localStorage.setItem('mystery.sound', '{not json')
    vi.resetModules()
    const fresh = await import('./sound')
    expect(renderSnapshot(fresh)).toEqual({ muted: false, unlocked: false })
  })
})

function renderSnapshot(mod: typeof import('./sound')) {
  let snap: ReturnType<typeof mod.useSound> | undefined
  function Probe() {
    snap = mod.useSound()
    return null
  }
  render(<Probe />)
  return snap
}

describe('cueFor', () => {
  it.each([
    ['board.noteAdded', undefined],
    ['board.noteEdited', undefined],
    ['stage.unlocked', undefined],
    ['stage.solutionRevealed', undefined],
    ['accusation.started', undefined],
    ['stage.hintRevealed', 'message'],
    ['phone.messageReceived', 'message'],
    ['phone.callReceived', undefined],
    ['accusation.failed', 'wrong'],
    ['accusation.attemptsExhausted', 'wrong'],
    ['accusation.succeeded', undefined],
    ['member.joined', undefined],
  ])('%s -> %s', (type, cue) => {
    expect(cueFor(type)).toBe(cue)
  })
})

describe('SoundControl', () => {
  it('is one toggle with no panel: locked at first, with a pulse and a state hint', () => {
    render(<SoundControl />)
    const button = screen.getByRole('button', { name: /Sonido/ })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(button).toHaveClass('is-locked')
    expect(screen.getByText('Sonido sin activar')).toBeInTheDocument()
    expect(button).not.toHaveAttribute('aria-expanded')
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
  })

  it('pressing it while locked unlocks and turns sound on, so choosing silence at the gate is not a dead end', async () => {
    render(<SoundControl />)
    await userEvent.click(screen.getByRole('button', { name: /Sonido/ }))
    const button = screen.getByRole('button', { name: 'Sonido' })
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(button).not.toHaveClass('is-locked')
    expect(screen.queryByText('Sonido sin activar')).not.toBeInTheDocument()
  })

  it('pressing it when sound is on mutes, and again un-mutes, remembering the choice', async () => {
    sound.unlock()
    render(<SoundControl />)
    await userEvent.click(screen.getByRole('button', { name: 'Sonido' }))
    expect(screen.getByRole('button', { name: /Sonido/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Sonido apagado')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('mystery.sound') ?? '{}').muted).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: /Sonido/ }))
    expect(screen.getByRole('button', { name: 'Sonido' })).toHaveAttribute('aria-pressed', 'true')
    expect(JSON.parse(localStorage.getItem('mystery.sound') ?? '{}').muted).toBe(false)
  })

  it('a muted wall that was never unlocked comes back with one press', async () => {
    sound.set({ muted: true })
    render(<SoundControl />)
    await userEvent.click(screen.getByRole('button', { name: /Sonido/ }))
    expect(screen.getByRole('button', { name: 'Sonido' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('SoundGate', () => {
  it('is a dialog whose primary button has focus and unlocks sound', async () => {
    const onDone = vi.fn()
    function Probe() {
      return <span>{useSound().unlocked ? 'unlocked' : 'locked'}</span>
    }
    render(
      <>
        <SoundGate onDone={onDone} />
        <Probe />
      </>,
    )
    expect(screen.getByRole('dialog', { name: '¿Encendemos el sonido?' })).toBeInTheDocument()
    const on = screen.getByRole('button', { name: 'Activar el sonido' })
    expect(on).toHaveFocus()
    await userEvent.click(on)
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(screen.getByText('unlocked')).toBeInTheDocument()
  })

  it('continues in silence from the second button', async () => {
    const onDone = vi.fn()
    render(<SoundGate onDone={onDone} />)
    await userEvent.click(screen.getByRole('button', { name: 'Seguir sin sonido' }))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('any printable key turns sound on', async () => {
    const onDone = vi.fn()
    render(<SoundGate onDone={onDone} />)
    await userEvent.keyboard('x')
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('ignores navigation keys and modified keys', async () => {
    const onDone = vi.fn()
    render(<SoundGate onDone={onDone} />)
    await userEvent.keyboard('{ArrowDown}{Tab}{Shift}')
    await userEvent.keyboard('{Control>}a{/Control}')
    expect(onDone).not.toHaveBeenCalled()
  })

  it('Enter on "continue without sound" stays silent', async () => {
    const onDone = vi.fn()
    let unlocked = false
    function Probe() {
      unlocked = useSound().unlocked
      return null
    }
    render(
      <>
        <SoundGate onDone={onDone} />
        <Probe />
      </>,
    )
    screen.getByRole('button', { name: 'Seguir sin sonido' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(unlocked).toBe(false)
  })

  it('Space on "continue without sound" also stays silent', async () => {
    const onDone = vi.fn()
    render(<SoundGate onDone={onDone} />)
    screen.getByRole('button', { name: 'Seguir sin sonido' }).focus()
    await userEvent.keyboard(' ')
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
