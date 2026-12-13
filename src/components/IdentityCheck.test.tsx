import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buildPrint } from './fingerprint'
import { IdentityCheck } from './IdentityCheck'
import { PrintBox } from './PrintBox'

describe('IdentityCheck', () => {
  it('follows the real state in its steps', () => {
    const { rerender } = render(<IdentityCheck phase="print" />)
    const step = (name: RegExp) => screen.getByText(name).closest('li')
    expect(step(/huella recibida/i)).toHaveAttribute('aria-current', 'step')
    rerender(<IdentityCheck phase="match" />)
    expect(screen.getByRole('heading', { name: 'Cotejando con el archivo…' })).toBeInTheDocument()
    expect(step(/huella recibida/i)).toHaveTextContent('(hecho)')
    expect(step(/cotejo con el archivo/i)).toHaveAttribute('aria-current', 'step')
    rerender(<IdentityCheck phase="enter" />)
    expect(screen.getAllByText('(hecho)')).toHaveLength(3)
  })

  it('turns into an alert with its actions when stalled', () => {
    render(
      <IdentityCheck phase="stalled">
        <button type="button">Recargar</button>
      </IdentityCheck>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('El archivo no contesta')
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument()
    expect(document.querySelector('[aria-current]')).toBeNull()
  })

  it('continues the animation when it remounts right away, and restarts after a pause', () => {
    const now = vi.spyOn(performance, 'now')
    now.mockReturnValue(10_000)
    const first = render(<IdentityCheck phase="print" />)
    now.mockReturnValue(10_800)
    first.unmount()
    now.mockReturnValue(11_000)
    const second = render(<IdentityCheck phase="match" />)
    expect(second.container.querySelector<HTMLElement>('.printbox')?.style.getPropertyValue('--elapsed')).toBe('1000ms')
    now.mockReturnValue(11_100)
    second.unmount()
    now.mockReturnValue(20_000)
    const third = render(<IdentityCheck phase="print" />)
    expect(third.container.querySelector<HTMLElement>('.printbox')?.style.getPropertyValue('--elapsed')).toBe('0ms')
    now.mockRestore()
  })

  it('starts a blank print fresh even right after another loader, so taking it later draws it whole', () => {
    const now = vi.spyOn(performance, 'now')
    now.mockReturnValue(30_000)
    const loader = render(<PrintBox mode="scan" />)
    now.mockReturnValue(30_900)
    loader.unmount()
    now.mockReturnValue(31_000)
    const blank = render(<PrintBox mode="blank" />)
    const box = blank.container.querySelector<HTMLElement>('.printbox')
    expect(box).toHaveAttribute('data-mode', 'blank')
    expect(box?.style.getPropertyValue('--elapsed')).toBe('0ms')
    now.mockRestore()
  })
})

describe('buildPrint', () => {
  it('draws the same print every time, core first, with marks inside the finger', () => {
    const a = buildPrint()
    expect(buildPrint()).toEqual(a)
    expect(a.ridges.length).toBeGreaterThan(8)
    expect(a.ridges[0].delay).toBe(0)
    expect(a.marks.length).toBeGreaterThan(2)
    expect(a.marks.length).toBeLessThanOrEqual(7)
  })
})
