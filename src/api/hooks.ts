import { useQuery } from '@tanstack/react-query'
import { useLeadAuth } from '../auth/useLeadAuth'
import { api } from './client'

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
