import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { es } from './es'
import i18n, { errorMessage } from './index'

describe('errorMessage', () => {
  it('maps known codes and falls back for unknown ones', () => {
    expect(errorMessage(new ApiError(404, 'CASE_NOT_FOUND'))).toMatch(/no está en tu archivo/i)
    expect(errorMessage(new ApiError(418, 'SOMETHING_NEW'))).toMatch(/algo no cuadra/i)
    expect(errorMessage(new Error('x'))).toMatch(/algo no cuadra/i)
  })
})

describe('errorMessage mapping', () => {
  it('gives every known code its own message, distinct from the generic one', () => {
    const generic = errorMessage(new Error('x'))
    for (const code of Object.keys(es.errors).filter((c) => c !== 'generic')) {
      const msg = errorMessage(new ApiError(400, code))
      expect(msg).toBe((es.errors as Record<string, string>)[code])
      expect(msg).not.toBe(generic)
    }
  })

  it('falls back to the generic message for non-errors and network failures', () => {
    const generic = es.errors.generic
    expect(errorMessage(undefined)).toBe(generic)
    expect(errorMessage(null)).toBe(generic)
    expect(errorMessage('boom')).toBe(generic)
    expect(errorMessage(new ApiError(0, 'NETWORK'))).toBe(
      'NETWORK' in es.errors ? (es.errors as Record<string, string>).NETWORK : generic,
    )
  })
})

describe('i18n instance', () => {
  it('is Spanish with unescaped interpolation and translates keys', () => {
    expect(i18n.language).toBe('es')
    expect(i18n.t('common.retry')).toBe(es.common.retry)
    expect(i18n.t('appName')).toBe('Kulprits')
    expect(i18n.exists('errors.generic')).toBe(true)
    expect(i18n.exists('errors.NOT_A_CODE')).toBe(false)
  })
})
