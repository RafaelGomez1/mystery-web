import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { decodePhotos, prefetchWall } from './wallQueries'

const decoded: string[] = []

describe('prefetchWall', () => {
  let client: QueryClient
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    decoded.length = 0
    vi.stubGlobal(
      'Image',
      class {
        src = ''
        decode() {
          decoded.push(this.src)
          return this.src.includes('rota') ? Promise.reject(new Error('rota')) : Promise.resolve()
        }
      },
    )
    vi.spyOn(api, 'searchBoard').mockResolvedValue({ generalNotes: [] } as never)
    vi.spyOn(api, 'searchMembers').mockResolvedValue([])
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reads the whole wall and decodes its photos, whatever a photo does', async () => {
    vi.spyOn(api, 'findInvestigation').mockResolvedValue({ caseId: 'c1' } as never)
    const characters = vi.spyOn(api, 'searchCharacters').mockResolvedValue([{ imageUrl: '/ana.webp' }, { imageUrl: '/rota.webp' }, {}] as never)
    await prefetchWall(client, 'inv-1')
    expect(characters).toHaveBeenCalledWith('DISPLAY', 'c1', 'inv-1')
    expect(client.getQueryData(['characters', 'c1', 'inv-1'])).toHaveLength(3)
    expect(client.getQueryData(['board', 'inv-1'])).toBeDefined()
    expect(client.getQueryData(['members', 'inv-1'])).toEqual([])
    expect(decoded).toEqual(['/ana.webp', '/rota.webp'])
  })

  it('leaves a failed read to the wall', async () => {
    vi.spyOn(api, 'findInvestigation').mockRejectedValue(new Error('red'))
    const characters = vi.spyOn(api, 'searchCharacters')
    await expect(prefetchWall(client, 'inv-1')).resolves.toBeUndefined()
    expect(characters).not.toHaveBeenCalled()
  })

  it('copes with a browser that cannot decode ahead', async () => {
    vi.stubGlobal('Image', class {})
    await expect(decodePhotos(['/ana.webp'])).resolves.toBeUndefined()
  })
})
