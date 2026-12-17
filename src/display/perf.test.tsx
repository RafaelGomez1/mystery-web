import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { beginSpan, listen, measured } from './perf'
import PerfProbe from './PerfProbe'
import { PerfRecorder } from './perfRecorder'

describe('spans without the readout', () => {
  it('do nothing, and still run the job', async () => {
    expect(() => beginSpan('unlock')()).not.toThrow()
    await expect(measured('ticketPrint', async () => 'hecho')).resolves.toBe('hecho')
  })

  it('end even when the job fails', async () => {
    const end = vi.fn()
    listen(() => end)
    await expect(measured('ticketFly', () => Promise.reject(new Error('roto')))).rejects.toThrow('roto')
    listen(null)
    expect(end).toHaveBeenCalledOnce()
  })
})

describe('PerfRecorder', () => {
  it('finds the longest freeze and the frames lost, up to the very end', () => {
    const recorder = new PerfRecorder()
    const end = recorder.begin('unlock', 0)
    recorder.frame(16)
    recorder.frame(33)
    recorder.frame(133) // six frames long: five lost
    end(183) // three frames long: two lost
    const { unlock } = recorder.figures().spans
    expect(unlock).toMatchObject({ count: 1, freeze: 100 })
    expect(unlock?.lost).toBeCloseTo(7 / 10)
  })

  it('does not call a 50 Hz or a 120 Hz screen slow', () => {
    for (const gap of [20, 8.3]) {
      const recorder = new PerfRecorder()
      const end = recorder.begin('finale', 0)
      for (let i = 1; i <= 50; i++) recorder.frame(i * gap)
      end(50 * gap)
      expect(recorder.figures().spans.finale?.lost).toBe(0)
    }
  })

  it('keeps the worst run of each figure and ends a span only once', () => {
    const recorder = new PerfRecorder()
    const first = recorder.begin('phone', 0)
    first(300)
    first(900)
    recorder.begin('phone', 1000)(1016)
    expect(recorder.figures().spans.phone).toMatchObject({ count: 2, median: 300, freeze: 300 })
    recorder.begin('phone', 2000)(2016)
    expect(recorder.figures().spans.phone).toMatchObject({ count: 3, median: 16, freeze: 300 })
  })

  it('measures animations that overlap, and forgets them when the page is hidden', () => {
    const recorder = new PerfRecorder()
    const a = recorder.begin('phone', 0)
    recorder.begin('postitAdd', 50)(90)
    recorder.drop()
    a(60_000)
    expect(recorder.busy).toBe(false)
    expect(recorder.figures().spans).toEqual({ postitAdd: { count: 1, median: 40, freeze: 40, lost: 1 } })
  })

  it('gives the median and the worst key, corrected by the browser when it took longer', () => {
    const recorder = new PerfRecorder()
    for (const [at, ms] of [[100, 20], [200, 30], [300, 40]]) recorder.key('portrait', at, ms)
    expect(recorder.figures().keys).toEqual({ portrait: { count: 3, median: 30, worst: 40 } })
    expect(recorder.correctKey(200.2, 180)).toBe(true)
    expect(recorder.correctKey(300, 8)).toBe(true)
    expect(recorder.correctKey(999, 500)).toBe(false)
    expect(recorder.figures().keys.portrait).toEqual({ count: 3, median: 40, worst: 180 })
  })

  it('keeps counting and remembers the worst key past the samples it holds', () => {
    const recorder = new PerfRecorder()
    recorder.key('other', 0, 400)
    for (let i = 1; i <= 250; i++) recorder.key('other', i * 10, 10)
    expect(recorder.figures().keys.other).toEqual({ count: 251, median: 10, worst: 400 })
  })
})

describe('PerfProbe', () => {
  let time = 0
  let frames: FrameRequestCallback[] = []
  let entries: (list: { getEntries: () => { name: string; startTime: number; duration: number }[] }) => void = () => {}

  /** Moves the clock and draws one frame. */
  const draw = async (ms: number) => {
    time += ms
    const due = frames
    frames = []
    await act(async () => {
      due.forEach((f) => f(time))
      await Promise.resolve()
    })
  }
  const rest = () => act(() => vi.advanceTimersByTimeAsync(600))
  const press = (timeStamp = time) => {
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
    Object.defineProperty(event, 'timeStamp', { value: timeStamp })
    document.activeElement?.dispatchEvent(event)
  }
  const row = (name: string) => screen.getByText(name).closest('tr')

  beforeEach(() => {
    time = 1000
    frames = []
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    vi.spyOn(performance, 'now').mockImplementation(() => time)
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    // A frame's message arrives at once: the browser's own order is checked in e2e.
    vi.stubGlobal(
      'MessageChannel',
      class {
        port1: { onmessage: (() => void) | null; close: () => void } = { onmessage: null, close: () => {} }
        port2 = { postMessage: () => this.port1.onmessage?.() }
      },
    )
    vi.stubGlobal(
      'PerformanceObserver',
      class {
        static supportedEntryTypes = ['event']
        constructor(callback: typeof entries) {
          entries = callback
        }
        observe() {}
        disconnect() {}
      },
    )
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.replaceChildren()
  })

  it('says what to do until there is something to show, and takes no focus', () => {
    const { container } = render(<PerfProbe />)
    expect(screen.getByText(/aquí saldrán las medidas/)).toBeInTheDocument()
    expect(container.querySelector('button, a, [tabindex]')).toBeNull()
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('lists an animation once it has ended, marking what is past the target', async () => {
    render(<PerfProbe />)
    const end = beginSpan('ticketPrint')
    await draw(16)
    await draw(250)
    await rest()
    expect(screen.queryByText('Mensaje: impresión')).not.toBeInTheDocument()
    end()
    await rest()
    expect(row('Mensaje: impresión')).toHaveTextContent('Mensaje: impresión125025088%')
    for (const cell of screen.getAllByText('250')) expect(cell).toHaveClass('is-over')
  })

  it('tells a change of portrait from any other key', async () => {
    const card = document.createElement('button')
    card.className = 'dk-polaroid'
    document.body.append(card)
    render(<PerfProbe />)
    press()
    press() // the copy under the standard name is the same key
    await draw(40)
    expect(frames).toHaveLength(0)
    press()
    card.focus()
    await draw(60)
    await rest()
    await rest()
    expect(row('Otras teclas')).toHaveTextContent('Otras teclas14040')
    expect(row('Cambiar de retrato')).toHaveTextContent('Cambiar de retrato16060')
    expect(row('Cambio de retrato')).toHaveTextContent('60')
  })

  it('does not take closing a card for a change of portrait', async () => {
    document.body.insertAdjacentHTML('beforeend', '<button class="dk-polaroid"></button><div class="dk-focus"><button id="back"></button></div>')
    render(<PerfProbe />)
    document.getElementById('back')!.focus()
    press()
    document.querySelector<HTMLElement>('.dk-polaroid')!.focus()
    await draw(40)
    await rest()
    expect(row('Otras teclas')).toHaveTextContent('Otras teclas14040')
    expect(screen.queryByText('Cambiar de retrato')).not.toBeInTheDocument()
  })

  it('takes the longer figure of the browser, and copes with a clock of its own', async () => {
    render(<PerfProbe />)
    press(5_000_000)
    const at = time
    await draw(30)
    act(() => entries({ getEntries: () => [{ name: 'keydown', startTime: at, duration: 208 }, { name: 'keyup', startTime: at, duration: 900 }] }))
    await rest()
    expect(row('Otras teclas')).toHaveTextContent('Otras teclas1208208')
  })

  it('does not take a hidden page for a freeze', async () => {
    render(<PerfProbe />)
    const end = beginSpan('solution')
    press()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await draw(60_000)
    end()
    await rest()
    expect(screen.getByText(/aquí saldrán las medidas/)).toBeInTheDocument()
  })

  it('stops measuring when it goes away', () => {
    const { unmount } = render(<PerfProbe />)
    unmount()
    beginSpan('unlock')
    expect(frames).toHaveLength(0)
  })
})
