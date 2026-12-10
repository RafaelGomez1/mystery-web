import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { SeatRole } from '../seat/seatStore'

/**
 * Who did it and how: every seat reads it once the investigation is finished, solved or with the attempts used up.
 * It never changes afterwards, so it is read once and kept.
 */
export function useCulprit(role: SeatRole, investigationId: string, finished: boolean) {
  return useQuery({
    queryKey: ['culprit', investigationId],
    enabled: finished && Boolean(investigationId),
    retry: 1,
    staleTime: Infinity,
    queryFn: () => api.findCulprit(role, investigationId),
  })
}
