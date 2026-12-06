import { useQuery } from '@tanstack/react-query'
import { useLeadAuth } from '../auth/useLeadAuth'
import { api } from './client'

/** The Lead's cases. Shared by the case list and the desk (to name the case). */
export function useCases() {
  const { getTokens } = useLeadAuth()
  return useQuery({
    queryKey: ['cases'],
    queryFn: async () => api.searchCases((await getTokens()).accessToken),
  })
}
