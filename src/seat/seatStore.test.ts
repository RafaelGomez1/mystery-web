import { describe, expect, it } from 'vitest'
import { seatStore } from './seatStore'

describe('seatStore', () => {
  it('keeps seats per investigation and the display code only for the session', () => {
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'LEAD' }, '12345678')
    expect(seatStore.get('i1')?.memberId).toBe('m1')
    expect(seatStore.get('i2')).toBeUndefined()
    expect(seatStore.displayCode('i1')).toBe('12345678')
    expect(localStorage.getItem('mystery.seats')).not.toContain('12345678')
  })

  it('clears everything on sign out', () => {
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'LEAD' }, '12345678')
    seatStore.clear()
    expect(seatStore.get('i1')).toBeUndefined()
    expect(seatStore.displayCode('i1')).toBeUndefined()
  })
})
