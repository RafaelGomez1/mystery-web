import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import { useLeadAuth } from '../auth/useLeadAuth'
import { seatStore } from '../seat/seatStore'

/**
 * Opens one of the Lead's cases: starts (or resumes) its investigation, registers the Lead's seat (the call sets the
 * seat cookie) and goes to the desk. Shared by Mis casos and the case page. `variables` is the case id being opened.
 */
export function useOpenCase() {
  const navigate = useNavigate()
  const { getTokens } = useLeadAuth()
  return useMutation({
    mutationFn: async (caseId: string) => {
      const { accessToken } = await getTokens()
      // Idempotent: returns the ongoing investigation of the case, or starts one (both answer 200).
      const investigation = await api.createInvestigation(accessToken, caseId)
      const member = await api.registerLead(accessToken, investigation.id)
      seatStore.save({ investigationId: investigation.id, memberId: member.id, role: 'LEAD' }, investigation.displayCode)
      return investigation
    },
    onSuccess: (investigation) => navigate(`/lead/${investigation.id}`),
  })
}
