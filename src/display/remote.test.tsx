import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { focusView, nearest, remoteControls, useRemote } from './remote'

const box = (left: number, top: number, width = 100, height = 50) => ({ left, top, right: left + width, bottom: top + height })

describe('nearest', () => {
  // A 3x2 grid, row by row.
  const grid = [box(0, 0), box(120, 0), box(240, 0), box(0, 70), box(120, 70), box(240, 70)]

  it('follows screen position in each direction', () => {
    const rest = (from: number) => grid.filter((_, i) => i !== from)
    const go = (from: number, direction: Parameters<typeof nearest>[2]) => rest(from)[nearest(grid[from], rest(from), direction)]
    expect(go(1, 'ArrowRight')).toBe(grid[2])
    expect(go(1, 'ArrowLeft')).toBe(grid[0])
    expect(go(1, 'ArrowDown')).toBe(grid[4])
    expect(go(4, 'ArrowUp')).toBe(grid[1])
  })

  it('answers -1 when there is nothing that way', () => {
    expect(nearest(grid[0], grid.slice(1), 'ArrowUp')).toBe(-1)
  })
})

function Wall({ onEscape, dialog }: { onEscape?: () => void; dialog?: boolean }) {
  useRemote()
  return (
    <div onKeyDown={(e) => e.key === 'Escape' && onEscape && (e.preventDefault(), onEscape())}>
      <button role="tab" aria-selected="true">
        tab
      </button>
      <button>izquierda</button>
      <button>derecha</button>
      <button disabled>no</button>
      {dialog && (
        <dialog open>
          <button>cerrar</button>
        </dialog>
      )}
    </div>
  )
}

function Wired({ children }: { children: ReactNode }) {
  useRemote()
  return children
}

/** jsdom has no layout: every control gets a place from its name. */
function place(places: Record<string, ReturnType<typeof box>>) {
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const at = places[this.textContent ?? ''] ?? box(0, 0)
    return { ...at, x: at.left, y: at.top, width: at.right - at.left, height: at.bottom - at.top, toJSON: () => at }
  })
}

describe('useRemote', () => {
  afterEach(() => vi.restoreAllMocks())

  it('passes over a control with something on top, checking no more than it needs', () => {
    render(<Wall />)
    const phone = document.createElement('div')
    phone.className = 'ph-device'
    place({ tab: box(0, 0), izquierda: box(120, 0), derecha: box(240, 0) })
    const asked: number[] = []
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: (x: number) => {
        asked.push(x)
        return x < 230 ? phone : screen.getByRole('button', { name: 'derecha' })
      },
    })
    try {
      screen.getByRole('tab').focus()
      fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
      expect(screen.getByRole('button', { name: 'derecha' })).toHaveFocus()
      expect(asked).toEqual([170, 290])
    } finally {
      Reflect.deleteProperty(document, 'elementFromPoint')
    }
  })

  it('moves focus with the arrows, and finds it again when it was lost', () => {
    place({ tab: box(0, 0), izquierda: box(0, 100), derecha: box(200, 100) })
    render(<Wall />)
    fireEvent.keyDown(document.body, { key: 'ArrowDown' })
    expect(screen.getByRole('tab')).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('tab'), { key: 'ArrowDown' })
    expect(screen.getByText('izquierda')).toHaveFocus()
    fireEvent.keyDown(screen.getByText('izquierda'), { key: 'ArrowRight' })
    expect(screen.getByText('derecha')).toHaveFocus()
    fireEvent.keyDown(screen.getByText('derecha'), { key: 'ArrowRight' })
    expect(screen.getByText('derecha')).toHaveFocus()
  })

  it('goes Up from a finished case to the way out, past a closer control in the header', () => {
    place({ salir: box(0, 0), sonido: box(600, 0), informe: box(600, 100) })
    render(
      <Wired>
        <header className="band">
          <button className="band__leave">salir</button>
          <button>sonido</button>
        </header>
        <div className="display__panel">
          <button>informe</button>
        </div>
      </Wired>,
    )
    screen.getByText('informe').focus()
    fireEvent.keyDown(screen.getByText('informe'), { key: 'ArrowUp' })
    expect(screen.getByText('salir')).toHaveFocus()
  })

  it('hands focus on when the focused control switches itself off or goes away', async () => {
    place({})
    render(<Wall />)
    const off = screen.getByText('derecha') as HTMLButtonElement
    off.focus()
    off.disabled = true
    await vi.waitFor(() => expect(screen.getByRole('tab')).toHaveFocus())
    const gone = screen.getByText('izquierda')
    gone.focus()
    gone.remove()
    await vi.waitFor(() => expect(screen.getByRole('tab')).toHaveFocus())
  })

  it('leaves the arrows to a scroll box with more to read', () => {
    place({ tab: box(0, 0), izquierda: box(0, 100) })
    render(<Wall />)
    const scroller = screen.getByRole('tab')
    scroller.style.overflowY = 'auto'
    Object.defineProperty(scroller, 'scrollHeight', { value: 500 })
    Object.defineProperty(scroller, 'clientHeight', { value: 100 })
    scroller.focus()
    expect(fireEvent.keyDown(scroller, { key: 'ArrowDown' })).toBe(true)
    expect(scroller).toHaveFocus()
  })

  const sectioned = (
    <Wired>
      <header className="band">
        <button>sonido</button>
      </header>
      <div role="tablist">
        <button role="tab" aria-selected="true">
          tab
        </button>
      </div>
      <section className="display__panel" id="view-panel-board">
        <button>carta</button>
        <button>otra</button>
        <div className="dk-book">
          <button>hoja</button>
        </div>
      </section>
      <aside className="display__dock">
        <button>llave</button>
      </aside>
    </Wired>
  )
  // As on the wall: the tab sits above and right of the first card, the mute button right of the last one.
  const wall = { sonido: box(900, 0), tab: box(200, 100), carta: box(0, 200), otra: box(400, 200), hoja: box(800, 500), llave: box(800, 700) }
  const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })

  it('keeps sideways arrows inside the view, whatever sits closer outside it', () => {
    place(wall)
    render(sectioned)
    screen.getByText('carta').focus()
    press('ArrowRight')
    expect(screen.getByText('otra')).toHaveFocus()
    press('ArrowRight')
    expect(screen.getByText('otra')).toHaveFocus()
    press('ArrowDown')
    expect(screen.getByText('otra')).toHaveFocus()
    press('ArrowLeft')
    press('ArrowLeft')
    expect(screen.getByText('carta')).toHaveFocus()
  })

  it('leads from section to section by the one route', () => {
    place(wall)
    render(sectioned)
    screen.getByText('carta').focus()
    const route = [
      ['ArrowUp', 'tab'],
      ['ArrowUp', 'sonido'],
      ['ArrowRight', 'sonido'],
      ['ArrowDown', 'hoja'],
      ['ArrowDown', 'llave'],
      ['ArrowUp', 'hoja'],
      ['ArrowUp', 'sonido'],
      ['ArrowLeft', 'tab'],
      ['ArrowDown', 'carta'],
    ]
    for (const [key, at] of route) {
      press(key)
      expect(screen.getByText(at), `${key} to ${at}`).toHaveFocus()
    }
  })

  it('goes back into a view on what was last focused there, or waits on the tab', async () => {
    place(wall)
    const { container } = render(sectioned)
    screen.getByText('otra').focus()
    screen.getByRole('tab').focus()
    focusView()
    expect(screen.getByText('otra')).toHaveFocus()
    const panel = container.querySelector('.display__panel')!
    panel.id = 'view-panel-evidences'
    panel.replaceChildren()
    focusView()
    expect(screen.getByRole('tab')).toHaveFocus()
    panel.appendChild(document.createElement('button'))
    await vi.waitFor(() => expect(panel.querySelector('button')).toHaveFocus())
  })

  it('skips the screen of the phone lying docked, and stops on the key on its corner', () => {
    place({ carta: box(0, 500), abrir: box(200, 500), '3': box(600, 500) })
    render(
      <Wired>
        <button>carta</button>
        <aside className="display__dock">
          <section className="phone">
            <div className="ph-frame">
              <button>abrir</button>
            </div>
            <button>3</button>
          </section>
        </aside>
      </Wired>,
    )
    screen.getByText('carta').focus()
    fireEvent.keyDown(screen.getByText('carta'), { key: 'ArrowRight' })
    expect(screen.getByText('3')).toHaveFocus()
  })

  const raised = (
    <Wired>
      <button role="tab" aria-selected="true">
        tab
      </button>
      <button>carta</button>
      <aside className="display__dock">
        <section className="phone is-raised">
          <div className="phone-stage">
            <button>cerrar</button>
            <div className="ph-frame">
              <button>llamadas</button>
              <button>mensajes</button>
            </div>
          </div>
        </section>
      </aside>
    </Wired>
  )
  const onWall = { tab: box(0, 0), carta: box(300, 500), llamadas: box(600, 500), mensajes: box(720, 500), cerrar: box(860, 100) }

  it('keeps the arrows inside the raised phone, its X included', () => {
    place(onWall)
    render(raised)
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
    screen.getByText('llamadas').focus()
    press('ArrowLeft')
    expect(screen.getByText('llamadas')).toHaveFocus()
    press('ArrowDown')
    expect(screen.getByText('llamadas')).toHaveFocus()
    press('ArrowRight')
    expect(screen.getByText('mensajes')).toHaveFocus()
    press('ArrowRight')
    expect(screen.getByText('cerrar')).toHaveFocus()
    press('ArrowUp')
    expect(screen.getByText('cerrar')).toHaveFocus()
  })

  it('walks into a phone that rose by itself', () => {
    place(onWall)
    render(raised)
    screen.getByText('carta').focus()
    fireEvent.keyDown(screen.getByText('carta'), { key: 'ArrowRight' })
    expect(screen.getByText('llamadas')).toHaveFocus()
  })

  it('finds lost focus again inside the raised phone, however close the wall is', async () => {
    place({ ...onWall, carta: box(850, 100) })
    render(raised)
    screen.getByText('cerrar').focus()
    screen.getByText('cerrar').remove()
    await vi.waitFor(() => expect(screen.getByText('mensajes')).toHaveFocus())
  })

  it('stays inside an open dialog', () => {
    place({})
    render(<Wall dialog />)
    expect(remoteControls()).toEqual([screen.getByText('cerrar')])
  })

  it('turns a TV Back key into Escape, and closes an open dialog with it', () => {
    const onEscape = vi.fn()
    const { unmount } = render(<Wall onEscape={onEscape} />)
    expect(fireEvent.keyDown(screen.getByText('derecha'), { key: 'GoBack' })).toBe(false)
    fireEvent.keyDown(screen.getByText('derecha'), { key: 'Unidentified', keyCode: 461 })
    expect(onEscape).toHaveBeenCalledTimes(2)
    unmount()
    render(<Wall dialog />)
    const close = vi.fn()
    document.querySelector('dialog')!.close = close
    fireEvent.keyDown(screen.getByText('cerrar'), { key: 'BrowserBack' })
    expect(close).toHaveBeenCalled()
  })

  it('leaves Back alone when nothing takes it', () => {
    render(<Wall />)
    expect(fireEvent.keyDown(screen.getByText('derecha'), { key: 'GoBack' })).toBe(true)
  })
})
