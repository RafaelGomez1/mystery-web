import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '../test/render'
import NotFound from './NotFound'

describe('NotFound', () => {
  it('explains the page is missing and links back to the lead area', () => {
    renderRoute(<NotFound />, { path: '/nope' })
    expect(screen.getByRole('heading', { name: 'Aquí no hay nada' })).toBeInTheDocument()
    expect(screen.getByText('Esa página no existe.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/lead')
  })
})
