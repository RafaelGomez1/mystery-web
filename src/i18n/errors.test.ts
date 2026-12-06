import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { errorMessage } from './index'

describe('errorMessage', () => {
  it('maps known codes and falls back for unknown ones', () => {
    expect(errorMessage(new ApiError(404, 'CASE_NOT_FOUND'))).toMatch(/no encontramos/i)
    expect(errorMessage(new ApiError(418, 'SOMETHING_NEW'))).toMatch(/algo ha fallado/i)
    expect(errorMessage(new Error('x'))).toMatch(/algo ha fallado/i)
  })
})
