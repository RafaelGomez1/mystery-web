import { config } from '../config'
import {
  previewCases,
  previewCatalogue,
  previewFindCatalogueCase,
  previewBuyCase,
  previewGame,
  previewInviteCode,
  previewBoard,
  previewPhone,
  previewCharacters,
  previewMemberStore,
  previewInvestigation,
  previewMember,
  previewDisplayMember,
  previewDetectiveMember,
  forDetective,
  previewUser,
} from '../preview/fixtures'
import type { SeatRole } from '../seat/seatStore'
import type { components } from './schema'

export type CaseSummary = components['schemas']['CaseSummaryResponse']
export type CasePurchased = components['schemas']['CasePurchasedResponse']
export type Price = components['schemas']['PriceResponse']
/** A live catalogue case as the list sends it. Genre and difficulty are codes (`MURDER`, `HARD`): see catalogueFormat. */
export type CatalogueCase = components['schemas']['CatalogueCaseSummaryResponse']
/** The public sheet of one live catalogue case, from its own endpoint: the summary plus the synopsis. */
export type CatalogueCaseDetail = components['schemas']['CatalogueCaseDetailResponse']
export type UserResponse = components['schemas']['UserResponse']
export type InvestigationResponse = components['schemas']['InvestigationResponse']
export type InvestigationState = components['schemas']['InvestigationStateResponse']
export type MemberResponse = components['schemas']['MemberResponse']
export type InviteCode = components['schemas']['InviteCodeResponse']
export type BoardNotes = components['schemas']['BoardNotesResponse']
export type BoardNote = components['schemas']['BoardNoteResponse']
export type Character = components['schemas']['CaseCharacterResponse']
export type PhoneEntry = components['schemas']['PhoneEntryResponse']
/**
 * A challenge stage of the case (`kind: 'CHALLENGE'`). `kind` is optional here on purpose: a stage without it is a
 * challenge too (older payloads and fixtures), so only `kind === 'INTRO'` is the intro.
 */
export type CurrentStage = Omit<components['schemas']['CurrentStageResponse'], 'kind'> & { kind?: 'CHALLENGE' }
/** The intro stage (la escena inicial): no number, challenge, hints, `totalStages` or `isLastStage`. `phase` is `NOT_STARTED` or `STARTED`. */
export type IntroStage = components['schemas']['IntroStageResponse']
export type IntroPhase = IntroStage['phase']
/** What `currentStage` of an investigation can be: the intro or a challenge stage. */
export type StageVariant = components['schemas']['CurrentStageVariantResponse']
/** The Display's read of the intro: `url` comes only while `STARTED`, and may be missing (video unavailable). */
export type Intro = components['schemas']['IntroResponse']

export function isIntroStage(stage: StageVariant | undefined | null): stage is IntroStage {
  return stage?.kind === 'INTRO'
}
/** The challenge stage, or undefined while the investigation is on the intro (or the state is not read yet). Use it before reading `number`, `challenge`, `hints`, `totalStages` or `isLastStage`. */
export function challengeStage(stage: StageVariant | undefined | null): CurrentStage | undefined {
  return stage && !isIntroStage(stage) ? stage : undefined
}
export type StageHint = components['schemas']['StageHintResponse']
export type Evidence = components['schemas']['InvestigationEvidenceResponse']
export type Culprit = components['schemas']['CulpritResponse']

/** Error with the stable `code` of the API error body. Branch on `code`, never on the message. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string) {
    super(code)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type Init = { method?: string; body?: unknown; headers?: Record<string, string> }

async function request<T>(path: string, init: Init, credentials: RequestCredentials): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${config.apiBaseUrl}${path}`, {
      method: init.method ?? 'GET',
      credentials,
      headers: {
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK')
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string } | null
    throw new ApiError(response.status, body?.code ?? 'UNKNOWN')
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Bearer routes (Lead commands). The cookie is ignored there. */
export function bearerFetch<T>(
  path: string,
  token: string,
  init: Init = {},
  credentials: RequestCredentials = 'omit',
) {
  return request<T>(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } }, credentials)
}

/** The `seat` query value for a role: which of the browser's seat cookies a call acts as. */
export function seatParam(role: SeatRole): string {
  return `seat=${role.toLowerCase()}`
}

/** `path` with the `seat` parameter appended. */
export function withSeat(path: string, role: SeatRole): string {
  return `${path}${path.includes('?') ? '&' : '?'}${seatParam(role)}`
}

/**
 * Seat routes: the HttpOnly part-<id>-<role> cookies travel with every call and `seat` says which one this
 * call acts as. The role is a required argument so no call can forget it.
 */
export function seatFetch<T>(role: SeatRole, path: string, init: Init = {}) {
  return request<T>(withSeat(path, role), init, 'include')
}

/** Registering has no seat yet: the endpoint itself says which role's cookie it sets. */
function registerFetch<T>(path: string, init: Init) {
  return request<T>(path, init, 'include')
}

const realApi = {
  registerUser: (token: string, idToken: string) =>
    bearerFetch<UserResponse>('/v1/api/users', token, { method: 'POST', headers: { 'X-Id-Token': idToken } }),
  searchCases: (token: string) => bearerFetch<CaseSummary[]>('/v1/api/cases', token),
  searchCatalogue: (token: string) => bearerFetch<CatalogueCase[]>('/v1/api/catalogue/cases', token),
  findCatalogueCase: (token: string, catalogueCaseId: string) =>
    bearerFetch<CatalogueCaseDetail>(`/v1/api/catalogue/cases/${encodeURIComponent(catalogueCaseId)}`, token),
  /** Buying (no payment yet): the API gives the user a copy (201), or answers 200 with the copy they already have. */
  purchaseCatalogueCase: (token: string, catalogueCaseId: string) =>
    bearerFetch<CasePurchased>(`/v1/api/catalogue/cases/${encodeURIComponent(catalogueCaseId)}/purchase`, token, {
      method: 'POST',
    }),
  createInvestigation: (token: string, caseId: string) =>
    bearerFetch<InvestigationResponse>('/v1/api/investigations', token, { method: 'POST', body: { caseId } }),
  // Bearer to authenticate, but 'include' so the browser stores (and later resends) the part-<id> Set-Cookie.
  // With 'omit' the cookie is silently dropped and every seat read afterwards is a 401.
  registerLead: (token: string, investigationId: string) =>
    bearerFetch<MemberResponse>(
      `/v1/api/investigations/${investigationId}/members/lead`,
      token,
      { method: 'POST' },
      'include',
    ),
  registerDisplay: (displayCode: string) =>
    registerFetch<MemberResponse>('/v1/api/investigations/members/display', { method: 'POST', body: { displayCode } }),
  registerDetective: (inviteCode: string) =>
    registerFetch<MemberResponse>('/v1/api/investigations/members/detective', { method: 'POST', body: { inviteCode } }),
  findInvestigation: (role: SeatRole, investigationId: string) =>
    seatFetch<InvestigationState>(role, `/v1/api/investigations/${investigationId}`),
  issueInviteCode: (token: string, investigationId: string) =>
    bearerFetch<InviteCode>(`/v1/api/investigations/${investigationId}/invite-code`, token, { method: 'POST' }),
  searchMembers: (role: SeatRole, investigationId: string) =>
    seatFetch<MemberResponse[]>(role, `/v1/api/investigations/${investigationId}/members`),
  searchEvidences: (role: SeatRole, investigationId: string) =>
    seatFetch<Evidence[]>(role, `/v1/api/investigations/${investigationId}/evidences`),
  searchBoard: (role: SeatRole, investigationId: string) =>
    seatFetch<BoardNotes>(role, `/v1/api/investigations/${investigationId}/board`),
  searchCharacters: (role: SeatRole, caseId: string, investigationId: string) =>
    seatFetch<Character[]>(role, `/v1/api/cases/${caseId}/characters?investigationId=${investigationId}`),
  addNote: (token: string, investigationId: string, note: { noteId: string; text: string; characterId?: string }) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/board/notes`, token, { method: 'POST', body: note }),
  editNote: (token: string, investigationId: string, noteId: string, text: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/board/notes/${noteId}`, token, {
      method: 'PATCH',
      body: { text },
    }),
  removeNote: (token: string, investigationId: string, noteId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/board/notes/${noteId}`, token, { method: 'DELETE' }),
  removeMember: (token: string, investigationId: string, memberId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/members/${memberId}`, token, { method: 'DELETE' }),
  searchPhone: (investigationId: string, after: number) =>
    seatFetch<{ entries: PhoneEntry[] }>('DISPLAY', `/v1/api/investigations/${investigationId}/phone?after=${after}&limit=100`),
  solve: (token: string, investigationId: string, characterId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/solve`, token, { method: 'POST', body: { characterId } }),
  startAccusation: (token: string, investigationId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/accusation/start`, token, { method: 'POST' }),
  /** Every seat reads it once the investigation is finished, solved or with the attempts used up. */
  findCulprit: (role: SeatRole, investigationId: string) => seatFetch<Culprit>(role, `/v1/api/investigations/${investigationId}/culprit`),
  abandon: (token: string, investigationId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/abandon`, token, { method: 'POST' }),
  revealHint: (token: string, investigationId: string, stageId: string, hintId: string) =>
    bearerFetch<void>(
      `/v1/api/investigations/${investigationId}/stages/${stageId}/hints/${hintId}/reveal`,
      token,
      { method: 'POST' },
    ),
  revealSolution: (token: string, investigationId: string, stageId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/stages/${stageId}/reveal`, token, { method: 'POST' }),
  unlockNextStage: (token: string, investigationId: string, stageId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/stages/${stageId}/unlock`, token, { method: 'POST' }),
  /** Lead command (scope `investigations:start-intro`): the Display starts the scene. 204, idempotent. */
  startIntro: (token: string, investigationId: string) =>
    bearerFetch<void>(`/v1/api/investigations/${investigationId}/intro/start`, token, { method: 'POST' }),
  /** Display seat only. */
  findIntro: (investigationId: string) => seatFetch<Intro>('DISPLAY', `/v1/api/investigations/${investigationId}/intro`),
  /** The Display at the end of the film, or the Lead skipping it. 204, idempotent; a detective gets 403. */
  finishIntro: (investigationId: string, role: 'LEAD' | 'DISPLAY') =>
    seatFetch<void>(role, `/v1/api/investigations/${investigationId}/intro/finish`, { method: 'POST' }),
}

const previewApi: typeof realApi = {
  registerUser: async () => previewUser,
  // A copy, like a real response: the preview purchase adds to the array in place.
  searchCases: async () => [...previewCases],
  searchCatalogue: async () => previewCatalogue,
  findCatalogueCase: async (_token, catalogueCaseId) => previewFindCatalogueCase(catalogueCaseId),
  purchaseCatalogueCase: async (_token, catalogueCaseId) => previewBuyCase(catalogueCaseId),
  createInvestigation: async (_token, caseId) => previewInvestigation(caseId),
  registerLead: async (_token, investigationId) => previewMember(investigationId),
  registerDisplay: async (displayCode) => previewDisplayMember(displayCode),
  registerDetective: async (inviteCode) => previewDetectiveMember(inviteCode),
  findInvestigation: async (role, investigationId) => {
    const state = previewGame.state(investigationId)
    // The real API narrows the state per seat: a detective gets revealed hints only, and no solution on the last stage.
    return role === 'DETECTIVE' ? forDetective(state) : state
  },
  issueInviteCode: async () => previewInviteCode(),
  searchMembers: async (_role, investigationId) => previewMemberStore.list(investigationId),
  searchEvidences: async () => previewGame.evidences(),
  searchBoard: async () => previewBoard.read(),
  searchCharacters: async () => previewCharacters,
  addNote: async (_t, _i, note) => previewBoard.add(note),
  editNote: async (_t, _i, noteId, text) => previewBoard.edit(noteId, text),
  removeNote: async (_t, _i, noteId) => previewBoard.remove(noteId),
  removeMember: async (_t, _i, memberId) => previewMemberStore.remove(memberId),
  searchPhone: async (_i, after) => ({ entries: previewPhone.filter((e) => e.number > after) }),
  solve: async (_t, _i, characterId) => previewGame.solve(characterId),
  startAccusation: async () => previewGame.startAccusation(),
  findCulprit: async () => previewGame.culprit(),
  abandon: async () => previewGame.abandon(),
  revealHint: async (_t, _i, _s, hintId) => previewGame.revealHint(hintId),
  revealSolution: async () => previewGame.revealSolution(),
  unlockNextStage: async () => previewGame.unlock(),
  startIntro: async () => previewGame.startIntro(),
  findIntro: async () => previewGame.intro(),
  finishIntro: async () => previewGame.finishIntro(),
}

export const api = config.previewMock ? previewApi : realApi
