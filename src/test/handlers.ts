import { http, HttpResponse } from 'msw'
import { config } from '../config'
import {
  previewBoard,
  previewCases,
  previewCatalogue,
  previewCatalogueDetails,
  previewCharacters,
  previewInvestigation,
  previewInviteCode,
  previewMember,
  previewPhone,
  previewUser,
} from '../preview/fixtures'

const url = (path: string) => `${config.apiBaseUrl}${path}`

/** Error body shape of the real API: `{ code }`. */
export const apiError = (status: number, code: string) => HttpResponse.json({ code }, { status })

/** Happy-path defaults for the read/command endpoints. Override per test with `server.use(...)`. */
export const handlers = [
  http.post(url('/v1/api/users'), () => HttpResponse.json(previewUser)),
  http.get(url('/v1/api/cases'), () => HttpResponse.json(previewCases)),
  http.get(url('/v1/api/catalogue/cases'), () => HttpResponse.json(previewCatalogue)),
  http.get(url('/v1/api/catalogue/cases/:id'), ({ params }) => {
    const item = previewCatalogueDetails.find((c) => c.id === params.id)
    return item ? HttpResponse.json(item) : apiError(404, 'CATALOGUE_CASE_NOT_FOUND')
  }),
  http.post(url('/v1/api/catalogue/cases/:id/purchase'), () => HttpResponse.json({ id: 'b0000000-0000-4000-8000-000000000001' }, { status: 201 })),
  http.post(url('/v1/api/investigations'), async ({ request }) => {
    const { caseId } = (await request.json()) as { caseId: string }
    return HttpResponse.json(previewInvestigation(caseId))
  }),
  http.post(url('/v1/api/investigations/:id/members/lead'), ({ params }) =>
    HttpResponse.json(previewMember(String(params.id))),
  ),
  http.post(url('/v1/api/investigations/:id/invite-code'), () => HttpResponse.json(previewInviteCode())),
  http.get(url('/v1/api/investigations/:id/board'), () => HttpResponse.json(previewBoard.read())),
  http.get(url('/v1/api/cases/:caseId/characters'), () => HttpResponse.json(previewCharacters)),
  http.get(url('/v1/api/investigations/:id/phone'), () => HttpResponse.json({ entries: previewPhone })),
  http.get(url('/v1/api/investigations/:id/members'), () => HttpResponse.json([])),
  http.get(url('/v1/api/investigations/:id/evidences'), () => HttpResponse.json([])),
]
