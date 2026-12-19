import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { config } from '../config'
import { apiError } from '../test/handlers'
import { server } from '../test/server'
import { api, ApiError, bearerFetch, challengeStage, isIntroStage, seatFetch, withSeat, type CurrentStage, type StageVariant } from './client'

/** The challenge stage of a read the test knows is on a challenge. */
const cs = (stage: StageVariant) => challengeStage(stage)!

const url = (p: string) => `${config.apiBaseUrl}${p}`

describe('ApiError', () => {
  it('carries status and code, and uses the code as message', () => {
    const e = new ApiError(404, 'CASE_NOT_FOUND')
    expect(e).toBeInstanceOf(Error)
    expect(e.name).toBe('ApiError')
    expect(e.status).toBe(404)
    expect(e.code).toBe('CASE_NOT_FOUND')
    expect(e.message).toBe('CASE_NOT_FOUND')
  })
})

describe('request mapping', () => {
  it('maps a network failure to NETWORK / status 0', async () => {
    server.use(http.get(url('/x'), () => HttpResponse.error()))
    await expect(seatFetch('LEAD', '/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK' })
  })

  it('reads the code from a JSON error body', async () => {
    server.use(http.get(url('/x'), () => apiError(409, 'STAGE_NOT_FINAL')))
    await expect(seatFetch('LEAD', '/x')).rejects.toMatchObject({ status: 409, code: 'STAGE_NOT_FINAL' })
  })

  it('falls back to UNKNOWN for a non-JSON error body', async () => {
    server.use(http.get(url('/x'), () => new HttpResponse('<html>boom</html>', { status: 502 })))
    await expect(seatFetch('LEAD', '/x')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN' })
  })

  it('falls back to UNKNOWN when the JSON body has no code', async () => {
    server.use(http.get(url('/x'), () => HttpResponse.json({ message: 'nope' }, { status: 500 })))
    await expect(seatFetch('LEAD', '/x')).rejects.toMatchObject({ status: 500, code: 'UNKNOWN' })
  })

  it('returns undefined on 204 and parsed JSON otherwise', async () => {
    server.use(
      http.delete(url('/x'), () => new HttpResponse(null, { status: 204 })),
      http.get(url('/y'), () => HttpResponse.json({ a: 1 })),
    )
    await expect(seatFetch('LEAD', '/x', { method: 'DELETE' })).resolves.toBeUndefined()
    await expect(seatFetch('LEAD', '/y')).resolves.toEqual({ a: 1 })
  })
})

describe('seat parameter', () => {
  it('adds the lowercase role to a path, with ? or & as needed', () => {
    expect(withSeat('/a', 'LEAD')).toBe('/a?seat=lead')
    expect(withSeat('/a?x=1', 'DETECTIVE')).toBe('/a?x=1&seat=detective')
    expect(withSeat('/a', 'DISPLAY')).toBe('/a?seat=display')
  })

  it('every seat read sends the seat of the role that asks, with cookies', async () => {
    const seen: string[] = []
    server.use(http.get(/\/v1\/api\/.*/, ({ request }) => {
      seen.push(new URL(request.url).search)
      return HttpResponse.json([])
    }))
    await api.searchMembers('LEAD', 'i1')
    await api.searchBoard('DISPLAY', 'i1')
    await api.searchEvidences('DETECTIVE', 'i1')
    await api.searchCharacters('LEAD', 'c1', 'i1').catch(() => undefined)
    await api.searchPhone('i1', 0).catch(() => undefined)
    expect(seen).toEqual([
      '?seat=lead',
      '?seat=display',
      '?seat=detective',
      '?investigationId=i1&seat=lead',
      '?after=0&limit=100&seat=display',
    ])
  })

  it('registering sends no seat: the endpoint says which cookie it sets', async () => {
    let search: string | undefined
    server.use(http.post(url('/v1/api/investigations/members/display'), ({ request }) => {
      search = new URL(request.url).search
      return HttpResponse.json({ id: 'm', investigationId: 'i', role: 'DISPLAY' })
    }))
    await api.registerDisplay('12345678')
    expect(search).toBe('')
  })
})

describe('credentials and headers', () => {
  it('bearerFetch sends the bearer token, JSON body, and omits cookies', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    let seen: { auth: string | null; type: string | null; body: unknown } | undefined
    server.use(
      http.post(url('/b'), async ({ request }) => {
        seen = {
          auth: request.headers.get('Authorization'),
          type: request.headers.get('Content-Type'),
          body: await request.json(),
        }
        return HttpResponse.json({})
      }),
    )
    await bearerFetch('/b', 'fake-token', { method: 'POST', body: { k: 'v' } })
    expect(seen).toEqual({ auth: 'Bearer fake-token', type: 'application/json', body: { k: 'v' } })
    expect(spy.mock.calls[0][1]).toMatchObject({ credentials: 'omit', method: 'POST' })
    spy.mockRestore()
  })

  it('seatFetch includes credentials and sends no content type without a body', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    let type: string | null = 'unset'
    server.use(
      http.get(url('/s'), ({ request }) => {
        type = request.headers.get('Content-Type')
        return HttpResponse.json({})
      }),
    )
    await seatFetch('LEAD', '/s')
    expect(type).toBeNull()
    expect(spy.mock.calls[0][1]).toMatchObject({ credentials: 'include', method: 'GET' })
    spy.mockRestore()
  })
})

describe('real api endpoints', () => {
  const calls: { method: string; path: string; auth: string | null; body: unknown }[] = []
  function catchAll() {
    calls.length = 0
    server.use(
      http.all(/.*\/v1\/api\/.*/, async ({ request }) => {
        const u = new URL(request.url)
        const text = await request.text()
        calls.push({
          method: request.method,
          path: u.pathname + u.search,
          auth: request.headers.get('Authorization'),
          body: text ? JSON.parse(text) : undefined,
        })
        return new HttpResponse(null, { status: 204 })
      }),
    )
  }

  it('registerLead uses bearer auth but includes credentials so the seat cookie is stored', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 201 }))
    await api.registerLead('T', 'i1')
    expect(spy.mock.calls[0][1]).toMatchObject({ credentials: 'include', method: 'POST' })
    expect((spy.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBe('Bearer T')
    spy.mockRestore()
  })

  it('builds the right method, path, auth and body for every call', async () => {
    catchAll()
    await api.registerUser('T', 'ID')
    await api.searchCases('T')
    await api.createInvestigation('T', 'case1')
    await api.registerLead('T', 'i1')
    await api.registerDisplay('12345678')
    await api.registerDetective('INVITE')
    await api.findInvestigation('LEAD', 'i1')
    await api.issueInviteCode('T', 'i1')
    await api.searchMembers('LEAD', 'i1')
    await api.searchEvidences('LEAD', 'i1')
    await api.searchBoard('LEAD', 'i1')
    await api.searchCharacters('LEAD', 'case1', 'i1')
    await api.addNote('T', 'i1', { noteId: 'n1', text: 'hi', characterId: 'c1' })
    await api.editNote('T', 'i1', 'n1', 'edited')
    await api.removeNote('T', 'i1', 'n1')
    await api.removeMember('T', 'i1', 'm1')
    await api.searchPhone('i1', 5)
    await api.solve('T', 'i1', 'c3')
    await api.startAccusation('T', 'i1')
    await api.findCulprit('LEAD', 'i1')
    await api.abandon('T', 'i1')
    await api.revealHint('T', 'i1', 's1', 'h1')
    await api.revealSolution('T', 'i1', 's1')
    await api.unlockNextStage('T', 'i1', 's1')
    await api.startIntro('T', 'i1')
    await api.findIntro('i1')
    await api.finishIntro('i1', 'DISPLAY')
    await api.finishIntro('i1', 'LEAD')
    const B = 'Bearer T'
    expect(calls).toEqual([
      { method: 'POST', path: '/v1/api/users', auth: B, body: undefined },
      { method: 'GET', path: '/v1/api/cases', auth: B, body: undefined },
      { method: 'POST', path: '/v1/api/investigations', auth: B, body: { caseId: 'case1' } },
      { method: 'POST', path: '/v1/api/investigations/i1/members/lead', auth: B, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/members/display', auth: null, body: { displayCode: '12345678' } },
      { method: 'POST', path: '/v1/api/investigations/members/detective', auth: null, body: { inviteCode: 'INVITE' } },
      { method: 'GET', path: '/v1/api/investigations/i1?seat=lead', auth: null, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/invite-code', auth: B, body: undefined },
      { method: 'GET', path: '/v1/api/investigations/i1/members?seat=lead', auth: null, body: undefined },
      { method: 'GET', path: '/v1/api/investigations/i1/evidences?seat=lead', auth: null, body: undefined },
      { method: 'GET', path: '/v1/api/investigations/i1/board?seat=lead', auth: null, body: undefined },
      { method: 'GET', path: '/v1/api/cases/case1/characters?investigationId=i1&seat=lead', auth: null, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/board/notes', auth: B, body: { noteId: 'n1', text: 'hi', characterId: 'c1' } },
      { method: 'PATCH', path: '/v1/api/investigations/i1/board/notes/n1', auth: B, body: { text: 'edited' } },
      { method: 'DELETE', path: '/v1/api/investigations/i1/board/notes/n1', auth: B, body: undefined },
      { method: 'DELETE', path: '/v1/api/investigations/i1/members/m1', auth: B, body: undefined },
      { method: 'GET', path: '/v1/api/investigations/i1/phone?after=5&limit=100&seat=display', auth: null, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/solve', auth: B, body: { characterId: 'c3' } },
      { method: 'POST', path: '/v1/api/investigations/i1/accusation/start', auth: B, body: undefined },
      { method: 'GET', path: '/v1/api/investigations/i1/culprit?seat=lead', auth: null, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/abandon', auth: B, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/stages/s1/hints/h1/reveal', auth: B, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/stages/s1/reveal', auth: B, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/stages/s1/unlock', auth: B, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/intro/start', auth: B, body: undefined },
      { method: 'GET', path: '/v1/api/investigations/i1/intro?seat=display', auth: null, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/intro/finish?seat=display', auth: null, body: undefined },
      { method: 'POST', path: '/v1/api/investigations/i1/intro/finish?seat=lead', auth: null, body: undefined },
    ])
  })

  it('sends the id token header on registerUser', async () => {
    let id: string | null = null
    server.use(
      http.post(url('/v1/api/users'), ({ request }) => {
        id = request.headers.get('X-Id-Token')
        return HttpResponse.json({ id: 'u' })
      }),
    )
    await api.registerUser('T', 'ID')
    expect(id).toBe('ID')
  })
})

describe('preview api', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  async function loadPreview() {
    vi.stubEnv('VITE_PREVIEW_MOCK', 'true')
    vi.resetModules()
    const client = await import('./client')
    const store = await import('../seat/seatStore')
    return { ...client, seatStore: store.seatStore, fixtures: await import('../preview/fixtures') }
  }

  it('is selected by VITE_PREVIEW_MOCK and never hits the network', async () => {
    const { api: p, fixtures } = await loadPreview()
    expect(await p.registerUser('t', 'i')).toEqual(fixtures.previewUser)
    expect(await p.searchCases('t')).toEqual(fixtures.previewCases)
    expect((await p.createInvestigation('t', 'case-x')).caseId).toBe('case-x')
    expect((await p.registerLead('t', 'inv9')).role).toBe('LEAD')
    expect((await p.registerDisplay('04817352')).role).toBe('DISPLAY')
    await expect(p.registerDisplay('00000000')).rejects.toMatchObject({ code: 'INVESTIGATION_NOT_JOINABLE' })
    await expect(p.registerDetective('wrong')).rejects.toMatchObject({ status: 404 })
    expect((await p.registerDetective('preview-invite-code-not-a-real-secret')).role).toBe('DETECTIVE')
    expect(await p.searchCharacters('LEAD', 'c', 'i')).toEqual(fixtures.previewCharacters)
    expect((await p.issueInviteCode('t', 'i')).code).toBeTruthy()
    expect(await p.searchPhone('i', 2)).toEqual({ entries: fixtures.previewPhone.filter((e) => e.number > 2) })
    expect(Array.isArray(await p.searchEvidences('LEAD', 'i'))).toBe(true)
    expect((await p.searchBoard('LEAD', 'i')).generalNotes.length).toBeGreaterThan(0)
  })

  it('manages board notes and members in memory', async () => {
    const { api: p } = await loadPreview()
    await p.addNote('t', 'i', { noteId: 'zz', text: 'nueva' })
    expect((await p.searchBoard('LEAD', 'i')).generalNotes.map((n) => n.text)).toContain('nueva')
    await p.editNote('t', 'i', 'zz', 'cambiada')
    expect((await p.searchBoard('LEAD', 'i')).generalNotes.find((n) => n.id === 'zz')?.text).toBe('cambiada')
    await p.removeNote('t', 'i', 'zz')
    expect((await p.searchBoard('LEAD', 'i')).generalNotes.some((n) => n.id === 'zz')).toBe(false)
    const members = await p.searchMembers('LEAD', 'i')
    expect(members.length).toBeGreaterThan(0)
    await p.removeMember('t', 'i', members[0].id)
    expect((await p.searchMembers('LEAD', 'i')).some((m) => m.id === members[0].id)).toBe(false)
  })

  it('narrows the state for a detective seat and advances the game', async () => {
    const { api: p } = await loadPreview()
    const lead = await p.findInvestigation('LEAD', 'i1')
    expect(cs(lead.currentStage).solutionRevealed).toBe(false)
    await p.revealSolution('t', 'i1', 's2')
    expect(cs((await p.findInvestigation('LEAD', 'i1')).currentStage).solution).toBeTruthy()
    const detective = await p.findInvestigation('DETECTIVE', 'i2')
    expect(cs(detective.currentStage).solution).toBeTruthy()
    expect((cs(detective.currentStage).hints ?? []).every((h) => h.revealed)).toBe(true)
    expect(cs(lead.currentStage).number).toBe(2)
    await p.revealHint('t', 'i1', 's2', 'h1-2')
    expect((await p.findInvestigation('LEAD', 'i1')).hintsUsed).toBe(2)
    await p.unlockNextStage('t', 'i1', 's2')
    expect(cs((await p.findInvestigation('LEAD', 'i1')).currentStage).number).toBe(3)
    expect(cs((await p.findInvestigation('LEAD', 'i1')).currentStage).isLastStage).toBe(true)
    await p.revealSolution('t', 'i1', 's3')
    expect(cs((await p.findInvestigation('DETECTIVE', 'i2')).currentStage).solution).toBeUndefined()
    expect((await p.findInvestigation('LEAD', 'i1')).accusationStartedAt).toBeUndefined()
    await p.startAccusation('t', 'i1')
    const startedAt = (await p.findInvestigation('LEAD', 'i1')).accusationStartedAt
    expect(startedAt).toBeTruthy()
    await p.startAccusation('t', 'i1') // starting again changes nothing
    expect((await p.findInvestigation('LEAD', 'i1')).accusationStartedAt).toBe(startedAt)
    const blind = await p.findInvestigation('DETECTIVE', 'i3')
    expect(blind.accusationStartedAt).toBeUndefined()
    expect(blind.accusedCharacters).toBeUndefined()
    await expect(p.findCulprit('LEAD', 'i1')).rejects.toMatchObject({ code: 'INVESTIGATION_NOT_FINISHED' })
    await expect(p.solve('t', 'i1', 'c1')).resolves.toBeUndefined()
    expect((await p.findInvestigation('LEAD', 'i1')).accusedCharacters).toEqual(['c1'])
    await expect(p.solve('t', 'i1', 'c3')).resolves.toBeUndefined()
    expect((await p.findInvestigation('LEAD', 'i1')).status).toBe('FINISHED')
    await expect(p.findCulprit('DETECTIVE', 'i1')).resolves.toMatchObject({ culprit: { id: 'c3' } }) // solved: every seat reads it
    await expect(p.startAccusation('t', 'i1')).rejects.toMatchObject({ code: 'INVESTIGATION_ALREADY_FINISHED' })
    await expect(p.solve('t', 'i1', 'c1')).rejects.toMatchObject({ code: 'INVESTIGATION_ALREADY_FINISHED' })
    await p.abandon('t', 'i1')
    expect((await p.findInvestigation('LEAD', 'i1')).status).toBe('CANCELED')
  })
})

describe('preview game accusation', () => {
  it('refuses to start before the last stage and reads the culprit once the attempts are gone', async () => {
    vi.resetModules()
    vi.doMock('../config', async (orig) => ({ ...(await orig<typeof import('../config')>()), config: { ...(await orig<typeof import('../config')>()).config, previewMock: true } }))
    const { api: p } = await import('./client')
    const { previewGame } = await import('../preview/fixtures')
    await expect(p.startAccusation('t', 'i1')).rejects.toMatchObject({ code: 'STAGE_NOT_FINAL' })
    previewGame.jumpToLastStage({ started: true })
    for (const id of ['c1', 'c2', 'c4']) await p.solve('t', 'i1', id)
    const state = await p.findInvestigation('LEAD', 'i1')
    expect(state.status).toBe('FINISHED')
    expect(state.accusedCharacters).toEqual(['c1', 'c2', 'c4'])
    await expect(p.findCulprit('DISPLAY', 'i1')).resolves.toMatchObject({ culprit: { id: 'c3' }, walkthrough: expect.any(String) })
    previewGame.jumpToLastStage({ accused: ['c1'] })
    expect((await p.findInvestigation('LEAD', 'i1')).accusationAttemptsLeft).toBe(2)
    vi.doUnmock('../config')
  })
})

describe('stage union', () => {
  const challenge: CurrentStage = { id: 's1', number: 1, title: 'T', totalStages: 3, isLastStage: false, challenge: { type: 'question', text: '?' } }
  it('tells the intro from a challenge, with or without `kind`', () => {
    const intro = { kind: 'INTRO', id: 's0', title: 'La escena', phase: 'NOT_STARTED' } as const
    expect(isIntroStage(intro)).toBe(true)
    expect(isIntroStage({ ...challenge, kind: 'CHALLENGE' })).toBe(false)
    expect(isIntroStage(challenge as StageVariant)).toBe(false)
    expect(isIntroStage(undefined)).toBe(false)
    expect(isIntroStage(null)).toBe(false)
  })

  it('challengeStage gives the stage, and nothing for the intro or an unread state', () => {
    const stage = { ...challenge, kind: 'CHALLENGE' } as StageVariant
    expect(challengeStage(stage)).toBe(stage)
    expect(challengeStage(challenge as StageVariant)).toMatchObject({ number: 1 })
    expect(challengeStage({ kind: 'INTRO', id: 's0', title: 'x', phase: 'STARTED' })).toBeUndefined()
    expect(challengeStage(undefined)).toBeUndefined()
    expect(challengeStage(null)).toBeUndefined()
  })
})

describe('preview intro', () => {
  const KEY = 'mystery.preview.intro'
  afterEach(() => {
    vi.doUnmock('../config')
    vi.resetModules()
    localStorage.clear()
  })
  async function load(mode?: string) {
    localStorage.clear()
    if (mode) localStorage.setItem(KEY, mode)
    vi.resetModules()
    vi.doMock('../config', async (orig) => ({ ...(await orig<typeof import('../config')>()), config: { ...(await orig<typeof import('../config')>()).config, previewMock: true } }))
    const { api: p } = await import('./client')
    const { previewBus } = await import('../preview/fixtures')
    const events: string[] = []
    previewBus.addEventListener('event', (e) => events.push((e as CustomEvent<{ type: string }>).detail.type))
    return { p, events }
  }

  it('is off by default: stage 2, and the intro reads as finished', async () => {
    const { p, events } = await load()
    expect(cs((await p.findInvestigation('LEAD', 'i')).currentStage).number).toBe(2)
    expect(await p.findIntro('i')).toEqual({ phase: 'FINISHED' })
    await p.startIntro('t', 'i')
    await p.finishIntro('i', 'DISPLAY')
    expect(events).toEqual([])
    expect(cs((await p.findInvestigation('LEAD', 'i')).currentStage).number).toBe(2)
  })

  it('moves NOT_STARTED -> STARTED -> first stage, emitting the events, idempotently', async () => {
    const { p, events } = await load('not_started')
    for (const role of ['LEAD', 'DISPLAY', 'DETECTIVE'] as const) {
      expect((await p.findInvestigation(role, 'i')).currentStage).toMatchObject({ kind: 'INTRO', phase: 'NOT_STARTED' })
    }
    expect(await p.findIntro('i')).toEqual({ phase: 'NOT_STARTED' })
    await expect(p.unlockNextStage('t', 'i', 's0')).rejects.toMatchObject({ status: 409, code: 'INTRO_NOT_FINISHED' })
    await p.startIntro('t', 'i')
    await p.startIntro('t', 'i')
    expect(events).toEqual(['investigation.introStarted'])
    expect((await p.findInvestigation('DISPLAY', 'i')).currentStage).toMatchObject({ kind: 'INTRO', phase: 'STARTED' })
    expect(await p.findIntro('i')).toEqual({ phase: 'STARTED', url: '/preview-intro.mp4' })
    await p.finishIntro('i', 'DISPLAY')
    await p.finishIntro('i', 'LEAD')
    expect(events).toEqual(['investigation.introStarted', 'stage.unlocked'])
    const stage = cs((await p.findInvestigation('LEAD', 'i')).currentStage)
    expect(stage).toMatchObject({ number: 1, solutionRevealed: false })
    expect(await p.findIntro('i')).toEqual({ phase: 'FINISHED' })
  })

  it('the Lead can skip a started scene, and a started scene may come without url', async () => {
    const { p, events } = await load('started_no_url')
    expect(await p.findIntro('i')).toEqual({ phase: 'STARTED' })
    await p.startIntro('t', 'i') // already started: nothing
    await p.finishIntro('i', 'LEAD')
    expect(events).toEqual(['stage.unlocked'])
    expect(cs((await p.findInvestigation('LEAD', 'i')).currentStage).number).toBe(1)
  })

  it('ignores an unknown stored mode', async () => {
    const { p } = await load('nonsense')
    expect(await p.findIntro('i')).toEqual({ phase: 'FINISHED' })
  })

  it('applies ?intro= on load and announces another tab\'s change', async () => {
    localStorage.clear()
    window.history.replaceState(null, '', '/?intro=not_started')
    vi.resetModules()
    const { previewGame, previewBus } = await import('../preview/fixtures')
    expect(previewGame.intro()).toEqual({ phase: 'NOT_STARTED' })
    const events: string[] = []
    previewBus.addEventListener('event', (e) => events.push((e as CustomEvent<{ type: string }>).detail.type))
    for (const newValue of ['started', 'off', 'not_started']) window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: 'off' }))
    expect(events).toEqual(['investigation.introStarted', 'stage.unlocked'])
    window.history.replaceState(null, '', '/')
  })

  it('opens this tab on stage 1 when another tab finishes the scene', async () => {
    localStorage.clear()
    vi.resetModules()
    const { previewGame } = await import('../preview/fixtures')
    expect(cs(previewGame.state('i').currentStage).number).toBe(2)
    window.dispatchEvent(new StorageEvent('storage', { key: KEY, oldValue: 'started', newValue: 'off' }))
    expect(cs(previewGame.state('i').currentStage)).toMatchObject({ number: 1, solutionRevealed: false })
  })
})
