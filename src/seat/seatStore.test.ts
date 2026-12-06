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

describe('seatStore edge cases', () => {
  it('keeps the display code out of storage when none is given and overwrites a seat per investigation', () => {
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'LEAD' })
    expect(seatStore.displayCode('i1')).toBeUndefined()
    expect(sessionStorage.getItem('mystery.displayCodes')).toBeNull()
    seatStore.save({ investigationId: 'i1', memberId: 'm9', role: 'LEAD' })
    expect(seatStore.get('i1')?.memberId).toBe('m9')
  })

  it('remove drops one seat and its code, leaving the others', () => {
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'DISPLAY' }, '11111111')
    seatStore.save({ investigationId: 'i2', memberId: 'm2', role: 'DISPLAY' }, '22222222')
    seatStore.remove('i1')
    expect(seatStore.get('i1')).toBeUndefined()
    expect(seatStore.displayCode('i1')).toBeUndefined()
    expect(seatStore.get('i2')?.memberId).toBe('m2')
    expect(seatStore.displayCode('i2')).toBe('22222222')
  })

  it('remove is safe when nothing is stored', () => {
    expect(() => seatStore.remove('nope')).not.toThrow()
    expect(seatStore.get('nope')).toBeUndefined()
  })

  it('treats corrupt storage as empty and recovers on save', () => {
    localStorage.setItem('mystery.seats', '{not json')
    sessionStorage.setItem('mystery.displayCodes', 'also bad')
    expect(seatStore.get('i1')).toBeUndefined()
    expect(seatStore.displayCode('i1')).toBeUndefined()
    expect(seatStore.findByRole('LEAD')).toBeUndefined()
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'LEAD' }, '12345678')
    expect(seatStore.get('i1')?.memberId).toBe('m1')
    expect(seatStore.displayCode('i1')).toBe('12345678')
  })

  it('persists the detective name', () => {
    seatStore.save({ investigationId: 'i1', memberId: 'm1', role: 'DETECTIVE', name: 'Lince' })
    expect(seatStore.get('i1')?.name).toBe('Lince')
  })
})
