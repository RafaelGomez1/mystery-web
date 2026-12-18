import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLeadAuth } from '../auth/useLeadAuth'
import type { SeatRole } from '../seat/seatStore'
import { ApiError, api, type CatalogueCase, type CatalogueCaseDetail } from './client'

type GetTokens = ReturnType<typeof useLeadAuth>['getTokens']

/** The cases query, also prefetched by the session gate so the case list opens already filled. */
export function casesQuery(getTokens: GetTokens) {
  return { queryKey: ['cases'], queryFn: async () => api.searchCases((await getTokens()).accessToken) }
}

/** The Lead's cases. Shared by the case list and the desk (to name the case). */
export function useCases() {
  const { getTokens } = useLeadAuth()
  return useQuery(casesQuery(getTokens))
}

/** The live catalogue, with prices. */
export function catalogueQuery(getTokens: GetTokens) {
  return { queryKey: ['catalogue'], queryFn: async () => api.searchCatalogue((await getTokens()).accessToken) }
}

export function useCatalogue() {
  const { getTokens } = useLeadAuth()
  return useQuery(catalogueQuery(getTokens))
}

/** A case page's content: the detail, or while it loads the list entry (no synopsis yet). */
export type CatalogueSheet = CatalogueCase & Partial<Pick<CatalogueCaseDetail, 'synopsis'>>

/**
 * One live catalogue case from its own endpoint. While it loads, the case's entry in the cached catalogue list
 * stands in (`isPlaceholderData`), so a page opened from the catalogue paints at once.
 */
export function useCatalogueCase(catalogueCaseId: string) {
  const { getTokens } = useLeadAuth()
  const queryClient = useQueryClient()
  return useQuery<CatalogueSheet>({
    queryKey: ['catalogue', catalogueCaseId],
    queryFn: async () => api.findCatalogueCase((await getTokens()).accessToken, catalogueCaseId),
    // A case that is not live (404) or an id that is not a UUID (400) will not change on a second try.
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
    placeholderData: () =>
      queryClient.getQueryData<CatalogueCase[]>(['catalogue'])?.find((c) => c.id === catalogueCaseId),
  })
}

/**
 * The Display's read of the opening scene (`{ phase, url? }`). Events only say when to read it again
 * (`investigation.introStarted`, `stage.unlocked`): the stream invalidates this key.
 */
export const introQuery = (investigationId: string) =>
  queryOptions({ queryKey: ['intro', investigationId], retry: false, queryFn: () => api.findIntro(investigationId) })

export function useIntro(investigationId: string, enabled = true) {
  return useQuery({ ...introQuery(investigationId), enabled })
}

/** Lead: "Empezar la investigación". The investigation is read again so the phase flips even before the event. */
export function useStartIntro(investigationId: string) {
  const { getTokens } = useLeadAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => api.startIntro((await getTokens()).accessToken, investigationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] }),
  })
}

/** The Display at the end of the film, or the Lead skipping it. */
export function useFinishIntro(investigationId: string, role: Extract<SeatRole, 'LEAD' | 'DISPLAY'>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.finishIntro(investigationId, role),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['investigation', investigationId] }),
        queryClient.invalidateQueries({ queryKey: ['intro', investigationId] }),
      ]),
  })
}
