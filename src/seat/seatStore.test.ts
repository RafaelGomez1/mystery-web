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

describe('findByRole', () => {
  it('returns the latest seat of a role, or nothing', () => {
    expect(seatStore.findByRole('DETECTIVE')).toBeUndefined()
    seatStore.save({ investigationId: 'a', memberId: 'm1', role: 'DETECTIVE', name: 'Lince' })
    seatStore.save({ investigationId: 'b', memberId: 'm2', role: 'DISPLAY' })
    seatStore.save({ investigationId: 'c', memberId: 'm3', role: 'DETECTIVE', name: 'Zorro' })
    expect(seatStore.findByRole('DETECTIVE')?.investigationId).toBe('c')
    expect(seatStore.findByRole('LEAD')).toBeUndefined()
  })
})
