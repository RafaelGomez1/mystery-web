import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import { SIGNED_URL_REFRESH_MS } from '../config'

export const investigationQuery = (investigationId: string) =>
  queryOptions({ queryKey: ['investigation', investigationId], retry: false, queryFn: () => api.findInvestigation('DISPLAY', investigationId) })

/** Kept as they are until their signed addresses run out: asking again would only load the same photos under new ones. */
export const charactersQuery = (caseId: string, investigationId: string) =>
  queryOptions({
    queryKey: ['characters', caseId, investigationId],
    staleTime: SIGNED_URL_REFRESH_MS,
    queryFn: () => api.searchCharacters('DISPLAY', caseId, investigationId),
  })

export const boardQuery = (investigationId: string) =>
  queryOptions({ queryKey: ['board', investigationId], queryFn: () => api.searchBoard('DISPLAY', investigationId) })

export const membersQuery = (investigationId: string) =>
  queryOptions({ queryKey: ['members', investigationId], queryFn: () => api.searchMembers('DISPLAY', investigationId) })

/** Downloads and decodes photos ahead of the board that shows them. One that fails is the board's to report. */
export async function decodePhotos(urls: readonly string[]): Promise<void> {
  await Promise.all(
    urls.map(async (url) => {
      const photo = new Image()
      photo.src = url
      await photo.decode?.().catch(() => {})
    }),
  )
}

/**
 * The wall's first reads, from the moment the code is accepted: they run under the "Acceso concedido" stamp and the
 * sound question, so the ticket has nothing to share the TV with. The wall asks again when it opens (its events start
 * only then), behind what is already here. A failure here is the wall's to show.
 */
export async function prefetchWall(client: QueryClient, investigationId: string): Promise<void> {
  void client.prefetchQuery(boardQuery(investigationId))
  void client.prefetchQuery(membersQuery(investigationId))
  await client.prefetchQuery(investigationQuery(investigationId))
  const caseId = client.getQueryData(investigationQuery(investigationId).queryKey)?.caseId
  if (!caseId) return
  const characters = charactersQuery(caseId, investigationId)
  await client.prefetchQuery(characters)
  await decodePhotos(photosOf(client.getQueryData(characters.queryKey)))
}

export const photosOf = (characters: readonly { imageUrl?: string | null }[] | undefined) =>
  (characters ?? []).flatMap((c) => (c.imageUrl ? [c.imageUrl] : []))
