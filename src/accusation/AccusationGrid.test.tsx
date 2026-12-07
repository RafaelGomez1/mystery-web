import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AccusationGrid } from './AccusationGrid'
import { AttemptPips } from './AttemptPips'
import { vibrate } from './vibrate'

const people = [
  { id: 'c1', name: 'Elvira', imageUrl: 'e.png' },
  { id: 'c2', name: 'Ramón', imageUrl: 'r.png' },
  { id: 'c3', name: 'Aurelio', imageUrl: 'a.png' },
]

describe('AccusationGrid as a mirror', () => {
  it('lists every character with no controls', () => {
    render(<AccusationGrid scale="wall" characters={people} accused={[]} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('stamps the wrongly accused and animates only the fresh one', () => {
    render(<AccusationGrid scale="wall" characters={people} accused={['c1', 'c2']} freshId="c2" />)
    expect(screen.getByRole('listitem', { name: 'Elvira, inocente' })).not.toHaveClass('is-fresh')
    expect(screen.getByRole('listitem', { name: 'Ramón, inocente' })).toHaveClass('is-fresh')
    expect(screen.getAllByText('Inocente')).toHaveLength(2)
    expect(screen.getByRole('listitem', { name: 'Aurelio' })).not.toHaveClass('is-accused')
  })

  it('lights the culprit and dims the rest once the case is solved', () => {
    render(<AccusationGrid scale="wall" characters={people} accused={['c1']} culpritId="c3" outcome="solved" />)
    expect(screen.getByRole('list', { name: 'Sospechosos' })).toHaveClass('is-solved')
    expect(screen.getByRole('listitem', { name: 'Aurelio, culpable' })).toHaveClass('is-culprit')
    expect(screen.getByText('Culpable')).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: 'Ramón' })).toHaveClass('is-dim')
  })

  it('dims everyone when the attempts ran out, and shows a loading note before the portraits arrive', () => {
    const { rerender } = render(<AccusationGrid scale="wall" characters={[]} accused={[]} status="loading" />)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando los retratos…')
    rerender(<AccusationGrid scale="wall" characters={people} accused={['c1']} culpritId="c3" outcome="exhausted" />)
    expect(screen.getByRole('list', { name: 'Sospechosos' })).toHaveClass('is-exhausted')
    expect(screen.getByRole('listitem', { name: 'Elvira, inocente' })).toBeInTheDocument()
  })
})

describe('AccusationGrid as the input', () => {
  it('picks one portrait at a time and cannot pick a ruled-out one', async () => {
    const onPick = vi.fn()
    render(<AccusationGrid scale="lead" characters={people} accused={['c1']} picked="c2" onPick={onPick} />)
    expect(screen.getByRole('radio', { name: 'Ramón' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Elvira, inocente' })).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: 'Aurelio' }))
    expect(onPick).toHaveBeenCalledWith('c3')
    await userEvent.click(screen.getByRole('radio', { name: 'Elvira, inocente' }))
    expect(onPick).toHaveBeenCalledTimes(1)
  })

  it('is disabled while an accusation is being sent', () => {
    render(<AccusationGrid scale="lead" characters={people} accused={[]} onPick={() => undefined} disabled />)
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })
})

describe('AttemptPips', () => {
  it('shows three marks, struck through as they are spent, with the count in words', () => {
    const { container, rerender } = render(<AttemptPips left={2} />)
    expect(screen.getByRole('img', { name: 'Quedan 2 intentos' })).toBeInTheDocument()
    expect(container.querySelectorAll('.pips__pip')).toHaveLength(3)
    expect(container.querySelectorAll('.pips__pip.is-used')).toHaveLength(1)
    rerender(<AttemptPips left={1} />)
    expect(screen.getByRole('img', { name: 'Queda 1 intento' })).toBeInTheDocument()
    expect(container.querySelectorAll('.pips__pip.is-used')).toHaveLength(2)
  })
})

describe('vibrate', () => {
  it('buzzes where the device can, and never throws where it cannot', () => {
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    vibrate('wrong')
    vibrate('solved')
    expect(buzz).toHaveBeenNthCalledWith(1, [200])
    expect(buzz).toHaveBeenNthCalledWith(2, [120, 60, 120, 60, 320])
    Object.defineProperty(navigator, 'vibrate', { value: () => { throw new Error('no') }, configurable: true })
    expect(() => vibrate('solved')).not.toThrow()
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
    expect(() => vibrate('wrong')).not.toThrow()
  })
})
