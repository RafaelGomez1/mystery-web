import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cueFor, sound, useSound } from './sound'
import { SoundControl } from './SoundControl'
import { SoundGate } from './SoundGate'

type Fake = { src: string; volume: number; play: ReturnType<typeof vi.fn>; fire: (t: string) => void }
let audios: Fake[]
let playResult: () => Promise<void>

beforeEach(() => {
  audios = []
  playResult = () => Promise.resolve()
  vi.stubGlobal(
    'Audio',
    class {
      volume = 1
      handlers = new Map<string, () => void>()
      play = vi.fn(() => playResult())
      src: string
      constructor(src: string) {
        this.src = src
        audios.push(this as unknown as Fake)
      }
      addEventListener(type: string, fn: () => void) {
        this.handlers.set(type, fn)
      }
      fire(type: string) {
        this.handlers.get(type)?.()
      }
    },
  )
  sound.reset()
  localStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

describe('sound.play', () => {
  it('is silent until unlocked', () => {
    sound.play('pin')
    expect(audios).toHaveLength(0)
  })

  it('plays the cue file at the cue volume once unlocked', () => {
    sound.unlock()
    sound.play('wax')
    expect(audios).toHaveLength(1)
    expect(audios[0].src).toBe('/sounds/wax.mp3')
    expect(audios[0].volume).toBe(0.8)
    expect(audios[0].play).toHaveBeenCalled()
  })

  it('does not play when muted or when the cue volume is zero', () => {
    sound.unlock()
    sound.set({ muted: true })
    sound.play('pin')
    sound.set({ muted: false, cues: 0 })
    sound.play('pin')
    expect(audios).toHaveLength(0)
  })

  it('stops trying a cue whose file fails to play', async () => {
    sound.unlock()
    playResult = () => Promise.reject(new Error('blocked'))
    sound.play('buzz')
    await Promise.resolve()
    await Promise.resolve()
    sound.play('buzz')
    expect(audios).toHaveLength(1)
  })

  it('stops trying a cue whose file errors', () => {
    sound.unlock()
    sound.play('ring')
    audios[0].fire('error')
    sound.play('ring')
    expect(audios).toHaveLength(1)
  })

  it('swallows a constructor that throws and skips that cue afterwards', () => {
    sound.unlock()
    vi.stubGlobal('Audio', function () {
      throw new Error('no audio')
    })
    expect(() => sound.play('stamp')).not.toThrow()
    vi.stubGlobal('Audio', class { constructor() { audios.push({} as Fake) } addEventListener() {} play() { return Promise.resolve() } })
    sound.play('stamp')
    expect(audios).toHaveLength(0)
  })
})

describe('sound settings', () => {
  it('persist to localStorage and notify subscribers', () => {
    const seen: number[] = []
    function Probe() {
      seen.push(useSound().voice)
      return null
    }
    render(<Probe />)
    act(() => sound.set({ voice: 0.4 }))
    expect(seen.at(-1)).toBe(0.4)
    expect(JSON.parse(localStorage.getItem('mystery.sound') ?? '{}')).toMatchObject({ voice: 0.4 })
  })

  it('keeps working when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    expect(() => sound.set({ muted: true })).not.toThrow()
    spy.mockRestore()
  })

  it('loads saved settings, clamping bad values, on a fresh module', async () => {
    localStorage.setItem('mystery.sound', JSON.stringify({ muted: true, ambience: 0.5, cues: 7, voice: 'x' }))
    vi.resetModules()
    const fresh = await import('./sound')
    const snapshot = renderSnapshot(fresh)
    expect(snapshot).toMatchObject({ muted: true, ambience: 0.5, cues: 0.8, voice: 1, unlocked: false })
  })

  it('falls back to defaults on corrupt storage', async () => {
    localStorage.setItem('mystery.sound', '{not json')
    vi.resetModules()
    const fresh = await import('./sound')
    expect(renderSnapshot(fresh)).toMatchObject({ muted: false, cues: 0.8 })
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
    ['board.noteAdded', 'pin'],
    ['board.noteEdited', 'paper'],
    ['stage.unlocked', 'paper'],
    ['stage.solutionRevealed', 'paper'],
    ['stage.hintRevealed', 'wax'],
    ['phone.messageReceived', 'buzz'],
    ['phone.callReceived', 'ring'],
    ['accusation.failed', 'stamp'],
    ['accusation.attemptsExhausted', 'stamp'],
    ['accusation.succeeded', 'stamp'],
    ['member.joined', undefined],
  ])('%s -> %s', (type, cue) => {
    expect(cueFor(type)).toBe(cue)
  })
})

describe('SoundControl', () => {
  it('starts as "Sin sonido" while locked and opens the panel', async () => {
    render(<SoundControl />)
    const button = screen.getByRole('button', { name: /Sin sonido/ })
    expect(screen.getByText('Sonido sin activar')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: 'Ajustes de sonido' })).toBeInTheDocument()
    await userEvent.click(button)
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  it('reads "Sonido" once unlocked and has no state hint', () => {
    sound.unlock()
    render(<SoundControl />)
    expect(screen.getByRole('button', { name: 'Sonido' })).toBeInTheDocument()
    expect(screen.queryByText('Sonido sin activar')).not.toBeInTheDocument()
  })

  it('mutes everything through the switch', async () => {
    sound.unlock()
    render(<SoundControl />)
    await userEvent.click(screen.getByRole('button', { name: 'Sonido' }))
    const mute = screen.getByRole('switch', { name: 'Silenciar todo' })
    expect(mute).not.toBeChecked()
    await userEvent.click(mute)
    expect(mute).toBeChecked()
    expect(screen.getByText('Sonido apagado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sin sonido/ })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('mystery.sound') ?? '{}').muted).toBe(true)
  })

  it('changes each volume layer with its slider', async () => {
    sound.unlock()
    render(<SoundControl />)
    await userEvent.click(screen.getByRole('button', { name: 'Sonido' }))
    const cues = screen.getByRole('slider', { name: 'Efectos' })
    expect(cues).toHaveValue('80')
    fireEvent.change(cues, { target: { value: '90' } })
    expect(cues).toHaveValue('90')
    fireEvent.change(cues, { target: { value: '70' } })
    expect(JSON.parse(localStorage.getItem('mystery.sound') ?? '{}').cues).toBe(0.7)
    expect(screen.getByRole('slider', { name: 'Ambiente' })).toHaveValue('0')
    expect(screen.getByRole('slider', { name: 'Voces' })).toHaveValue('100')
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
