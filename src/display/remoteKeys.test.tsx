import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import KeyProbe from './KeyProbe'
import { standardKey } from './remoteKeys'

describe('standardKey', () => {
  it.each([
    [{ key: 'Left', keyCode: 37 }, 'ArrowLeft'],
    [{ key: 'Unidentified', keyCode: 40 }, 'ArrowDown'],
    [{ key: '', keyCode: 38 }, 'ArrowUp'],
    [{ key: 'Unidentified', keyCode: 53 }, '5'],
    [{ key: '', keyCode: 105 }, '9'],
    [{ key: 'Unidentified', keyCode: 461 }, 'Escape'],
    [{ key: 'GoBack', keyCode: 0 }, 'Escape'],
  ])('names %o %s', (event, name) => {
    expect(standardKey(event)).toBe(name)
  })

  it('leaves alone a key that already says what it is, and one it does not know', () => {
    expect(standardKey({ key: 'ArrowLeft', keyCode: 37 })).toBeUndefined()
    expect(standardKey({ key: '5', keyCode: 53 })).toBeUndefined()
    expect(standardKey({ key: 'Unidentified', keyCode: 0 })).toBeUndefined()
  })
})

describe('KeyProbe', () => {
  it('lists what each key sent, newest first, and errors', () => {
    render(<KeyProbe />)
    expect(screen.getByText('Pulse las teclas del mando.')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'Unidentified', keyCode: 39 })
    fireEvent(window, new ErrorEvent('error', { message: 'boom' }))
    expect(screen.getByText(/keydown key=Unidentified keyCode=39/)).toBeInTheDocument()
    expect(screen.getByText('error boom')).toBeInTheDocument()
  })
})
