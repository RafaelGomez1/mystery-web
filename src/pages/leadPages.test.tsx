import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { loadCaseList, loadDesk, loadLeadPage, pageRoute, shared } from './leadPages'

vi.mock('./CaseList', () => ({ default: () => null }))
vi.mock('./Desk', () => ({ default: () => null }))

describe('leadPages', () => {
  it('picks the case list on /lead and the desk on a case, sharing one download', async () => {
    expect(loadLeadPage('/lead')).toBe(loadCaseList())
    expect(loadLeadPage('/lead/')).toBe(loadCaseList())
    expect(loadLeadPage('/lead/inv-1')).toBe(loadDesk())
    await expect(loadCaseList()).resolves.toHaveProperty('default')
  })

  it('downloads once, and again after a failed attempt', async () => {
    const page = { default: () => null }
    const load = vi.fn().mockRejectedValueOnce(new Error('chunk')).mockResolvedValue(page)
    const get = shared(load)
    await expect(get()).rejects.toThrow('chunk')
    await expect(get()).resolves.toBe(page)
    await get()
    expect(load).toHaveBeenCalledTimes(2)
  })
  it('renders a preloaded page without suspending, and a cold one through lazy', async () => {
    const page = { default: () => <p>página</p> }
    const warm = shared(async () => page)
    await warm()
    const Warm = pageRoute(warm)
    const { unmount } = render(<Suspense fallback={<p>Un momento…</p>}><Warm /></Suspense>)
    expect(screen.getByText('página')).toBeInTheDocument()
    unmount()
    const Cold = pageRoute(shared(async () => page))
    render(<Suspense fallback={<p>Un momento…</p>}><Cold /></Suspense>)
    expect(screen.getByText('Un momento…')).toBeInTheDocument()
    expect(await screen.findByText('página')).toBeInTheDocument()
  })
})
