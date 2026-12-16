import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RECORDINGS, RETRY_MS } from './recordings'
import { cueFor, RING_EVERY_MS, sound, useSound, type Cue } from './sound'
import { SoundControl } from './SoundControl'
import { SoundGate } from './SoundGate'

/** A recording stand-in for Web Audio: every node is a chainable stub and we count what starts. */
let started: number
let contexts: number
/** What each recording was started with: [when, offset into the file], and when it stops. */
let takes: { at: number; from: number; until: number; loop: boolean }[]
/** Gains told to fade to nothing. */
let faded: number
function installAudio() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), setTargetAtTime: () => faded++ })
  const node = (extra: object = {}) => {
    const n: Record<string, unknown> = { connect: vi.fn((to: unknown) => to ?? n), disconnect: vi.fn(), ...extra }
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
      createBiquadFilter() { return node({ frequency: param(), Q: param(), gain: param() }) }
      createBuffer(_c: number, length: number) { return { getChannelData: () => new Float32Array(length) } }
      createDynamicsCompressor() { return node({ threshold: param(), ratio: param(), attack: param() }) }
      createBufferSource() {
        const src = node({
          loop: false,
          playbackRate: param(),
          start(at: number, from?: number) {
            started++
            if (from !== undefined) takes.push({ at, from, until: 0, loop: src.loop as boolean })
          },
          stop(until: number) {
            if ((src.buffer as { recorded?: boolean }).recorded) takes[takes.length - 1].until = until
          },
        })
        return src
      }
    },
  )
}

function installDecoder() {
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData = (bytes: ArrayBuffer) => (bytes.byteLength ? Promise.resolve({ recorded: true }) : Promise.reject(new Error('unreadable')))
    },
  )
}

/** Serves the recordings: `bad` names the files that fail. */
function serveRecordings(bad: (url: string) => boolean = () => false, bytes = 8) {
  const get = vi.fn((url: string) => Promise.resolve(new Response(new ArrayBuffer(bytes), { status: bad(url) ? 500 : 200 })))
  vi.stubGlobal('fetch', get)
  return get
}
/** Lets the downloads and decoding finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  started = 0
  contexts = 0
  takes = []
  faded = 0
  serveRecordings(() => true)
  installAudio()
  installDecoder()
  sound.reset()
  localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('sound.play', () => {
  it('is silent until unlocked', () => {
    sound.play('lift')
    expect(started).toBe(0)
  })

  it.each(['wrong', 'cellDoor', 'message', 'lift', 'string', 'sting', 'teletype'] as const)('synthesizes %s once unlocked', (cue) => {
    sound.unlock()
    sound.play(cue)
    expect(started).toBeGreaterThan(0)
    expect(contexts).toBe(1)
  })

  it('does not play while muted', () => {
    sound.unlock()
    sound.set({ muted: true })
    sound.play('lift')
    expect(started).toBe(0)
    sound.set({ muted: false })
    sound.play('lift')
    expect(started).toBeGreaterThan(0)
  })

  it('does nothing, quietly, where Web Audio does not exist', () => {
    vi.stubGlobal('AudioContext', undefined)
    sound.unlock()
    expect(() => sound.play('lift')).not.toThrow()
    expect(() => sound.startRing()()).not.toThrow()
  })

  it('swallows a context that throws', () => {
    vi.stubGlobal('AudioContext', function () {
      throw new Error('no audio')
    })
    sound.unlock()
    expect(() => sound.play('wrong')).not.toThrow()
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
    expect(() => sound.play('lift')).not.toThrow()
  })
})

describe('the recordings', () => {
  it('are downloaded in the background, the ones that carry news first, and each file once', async () => {
    const get = serveRecordings()
    sound.preload()
    sound.preload()
    expect(get.mock.calls.map(([url]) => url)).toEqual(['wrong', 'cellDoor', 'sting', 'ring', 'message'].map((cue) => RECORDINGS[cue as Cue]?.url))
    await settle()
    const urls = get.mock.calls.map(([url]) => url)
    expect(new Set(urls).size).toBe(urls.length)
    expect(new Set(urls)).toEqual(new Set(Object.values(RECORDINGS).map((r) => r.url)))
  })

  it('are not downloaded where there is nothing to play them with', () => {
    const get = serveRecordings()
    vi.unstubAllGlobals()
    vi.stubGlobal('fetch', get)
    sound.preload()
    expect(get).not.toHaveBeenCalled()
  })

  it.each(Object.keys(RECORDINGS) as Cue[])('play %s from the file, inside its usable part', async (cue) => {
    serveRecordings()
    sound.preload()
    await settle()
    sound.unlock()
    await settle()
    sound.play(cue)
    const r = RECORDINGS[cue]
    expect(takes.length).toBeGreaterThan(0)
    for (const take of takes) {
      expect(take.from).toBeGreaterThanOrEqual(r?.start ?? 0)
      expect(take.from).toBeLessThanOrEqual((r?.start ?? 0) + (r?.length ?? 0))
    }
  })

  it('are ready before sound is turned on, with no live context made for it', async () => {
    serveRecordings()
    sound.preload()
    await settle()
    expect(contexts).toBe(0)
    sound.unlock()
    sound.play('stamp')
    expect(takes).toHaveLength(1)
  })

  it('that arrive after sound was turned on play too', async () => {
    serveRecordings()
    sound.unlock()
    sound.preload()
    await settle()
    sound.play('stamp')
    expect(takes).toHaveLength(1)
  })

  it('are not asked for twice while a slow download is on its way', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    const get = vi.fn(() => new Promise<Response>(() => undefined))
    vi.stubGlobal('fetch', get)
    sound.unlock()
    sound.preload()
    const first = get.mock.calls.length
    now.mockReturnValue(1_000_000 + RETRY_MS * 2)
    sound.preload()
    sound.play('wrong')
    expect(get).toHaveBeenCalledTimes(first)
    now.mockRestore()
  })

  it('last as long as the writing, however long it is', async () => {
    serveRecordings()
    sound.unlock()
    sound.preload()
    await settle()
    sound.play('marker', 9)
    expect(takes).toHaveLength(1)
    expect(takes[0].loop).toBe(true)
    expect(takes[0].until).toBeCloseTo(9.03, 2)
    takes = []
    sound.play('pencil', 4)
    expect(takes.length).toBeGreaterThan(3)
    expect(takes.at(-1)?.until).toBeLessThanOrEqual(4.04)
    takes = []
    sound.play('pencil')
    expect(takes.length).toBeGreaterThan(0)
  })

  it('that are missing leave a verdict to its synthesized stand-in, and a pen silent', async () => {
    sound.unlock()
    sound.preload()
    await settle()
    sound.play('marker', 1)
    expect(started).toBe(0)
    sound.play('wrong')
    expect(started).toBeGreaterThan(0)
    expect(takes).toHaveLength(0)
  })

  it.each([
    ['cannot be read', () => serveRecordings(undefined, 0)],
    ['never arrive', () => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))))],
  ])('that %s fall back the same way', async (_name, serve) => {
    serve()
    sound.unlock()
    sound.preload()
    await settle()
    sound.play('message')
    expect(started).toBeGreaterThan(0)
    expect(takes).toHaveLength(0)
  })

  it('that failed are asked for again by a later cue, not by every cue', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    sound.unlock()
    sound.preload()
    await settle()
    const get = serveRecordings()
    sound.play('key')
    expect(get).not.toHaveBeenCalled()
    now.mockReturnValue(1_000_000 + RETRY_MS)
    sound.play('key')
    sound.play('key')
    expect(get).toHaveBeenCalledTimes(1)
    await settle()
    sound.play('key')
    expect(takes).toHaveLength(1)
    now.mockRestore()
  })
})

describe('muting', () => {
  it('cuts what is already sounding, and the next cue is heard again', () => {
    vi.useFakeTimers()
    sound.unlock()
    sound.play('cellDoor')
    expect(faded).toBe(0)
    sound.set({ muted: true })
    expect(faded).toBe(1)
    vi.runAllTimers()
    sound.set({ muted: false })
    started = 0
    sound.play('cellDoor')
    expect(started).toBeGreaterThan(0)
  })
})

describe('sound.startRing', () => {
  it('cuts the buzz that is sounding when the call is answered', () => {
    sound.unlock()
    const stop = sound.startRing()
    expect(faded).toBe(0)
    stop()
    expect(faded).toBe(1)
  })

  it('rings now and every cycle until stopped', () => {
    vi.useFakeTimers()
    sound.unlock()
    const stop = sound.startRing()
    const first = started
    expect(first).toBeGreaterThan(0)
    vi.advanceTimersByTime(RING_EVERY_MS)
    expect(started).toBeGreaterThan(first)
    stop()
    const after = started
    vi.advanceTimersByTime(10_000)
    expect(started).toBe(after)
  })

  it('buzzes from the recording, also when it arrives mid-call, and again after muting and unmuting', async () => {
    const get = serveRecordings()
    const cycles = vi.spyOn(window, 'setInterval')
    sound.unlock()
    const stop = sound.startRing()
    const cycle = cycles.mock.calls[0][0] as () => void
    expect(takes).toHaveLength(0)
    expect(started).toBeGreaterThan(0)
    expect(get).toHaveBeenCalledTimes(1)
    await settle()
    cycle()
    expect(takes).toHaveLength(1)
    sound.set({ muted: true })
    cycle()
    expect(takes).toHaveLength(1)
    sound.set({ muted: false })
    cycle()
    expect(takes).toHaveLength(2)
    stop()
    cycles.mockRestore()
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
    expect(screen.getByRole('dialog', { name: '¿Con sonido?' })).toBeInTheDocument()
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
