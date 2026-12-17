import type { Page, Route } from '@playwright/test'

/** Independent of src/preview: e2e must not share fixtures with the code it checks. */
export const CASE_ID = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'
export const INVESTIGATION_ID = '9f8e7d6c-1111-4222-8333-444455556666'
export const DISPLAY_CODE = '04817352'
export const INVITE_CODE = 'e2e-invite-code-not-a-secret'

/** What explains the first stage's solution, about as long as a real one. */
export const WALKTHROUGH = [
  'El registro marca la llamada a las 3:12, tres minutos antes de que llegara el tren: quien llamó ya estaba en la estación.',
  'La única cabina con un número que empieza por 91 es la del andén 4, junto a la taquilla. Desde el andén solo se ve su puerta, y por eso el revisor no vio a nadie.',
]
const STAGES = [
  { title: 'La llamada de madrugada', text: '¿Desde qué teléfono se hizo la llamada?', hints: ['Mira la hora del registro.', 'La cabina estaba junto al andén.'], solution: 'Desde la cabina del andén 4.' },
  { title: 'El andén vacío', text: '¿Quién validó el billete de Elvira?', hints: ['Fíjate en la cartera.'], solution: 'El jefe de estación.' },
  { title: 'Quién fue', text: '', hints: [], solution: 'Fue Elvira.' },
]
export const CHARACTERS = [
  { id: 'c1', name: 'Elvira Montes', imageUrl: '' },
  { id: 'c2', name: 'Ramón el revisor', imageUrl: '' },
  { id: 'c3', name: 'Don Aurelio', imageUrl: '' },
]
export const CULPRIT = 'c3'

/** The live catalogue as each case's endpoint sends it (the list leaves out the synopsis): c1 and c2 are already in the Lead's archive. */
export const CATALOGUE = [
  { id: 'a1000000-0000-4000-8000-000000000001', caseReference: 'c1', title: 'El último tren a Chamartín', price: { amountMinor: 1299, currency: 'EUR' }, genre: 'MISSING_PERSON', players: { min: 3, max: 6 }, durationMinutes: 90, difficulty: 'EASY', coverUrl: '', synopsis: '' },
  { id: 'a1000000-0000-4000-8000-000000000002', caseReference: 'c2', title: 'Veneno en el Teatro Real', price: { amountMinor: 1499, currency: 'EUR' }, genre: 'MURDER', players: { min: 4, max: 8 }, durationMinutes: 120, difficulty: 'MEDIUM', coverUrl: '', synopsis: '' },
  {
    id: 'a1000000-0000-4000-8000-000000000003', caseReference: 'NBLA0451', title: 'Niebla en el puerto', price: { amountMinor: 1699, currency: 'EUR' }, genre: 'MURDER', players: { min: 4, max: 6 }, durationMinutes: 150, difficulty: 'HARD', coverUrl: '',
    synopsis: 'Vigo, noviembre de 1954. La sirena del muelle suena a las tres de la madrugada y, cuando la niebla se levanta, el capataz aparece flotando junto a la grúa número cuatro.\n\nTenéis una noche para reconstruir lo que pasó entre la taberna, la lonja y el carguero que zarpa al amanecer.',
  },
  { id: 'a1000000-0000-4000-8000-000000000004', caseReference: 'TLNU8832', title: 'Telón: la última función', price: { amountMinor: 1699, currency: 'EUR' }, genre: 'THEFT', players: { min: 3, max: 6 }, durationMinutes: 90, difficulty: 'MEDIUM', coverUrl: '', synopsis: '' },
]

/** The seat routes of the API: each read needs `?seat=`. */
const SEAT_PATHS = /\/v1\/api\/(investigations\/[^/]+(\/(events|phone|evidences|culprit|board|members))?|cases\/[^/]+\/characters)$/

type Member = { id: string; investigationId: string; role: 'LEAD' | 'DISPLAY' | 'DETECTIVE'; name?: string; registeredAt: string }
type Note = { id: string; text: string; characterId?: string }

/** Stateful fake of the Mystery API. Tests mutate `state` and call `emit` to push SSE events. */
export class FakeBackend {
  stage = 0
  revealedHints = 0
  solutionRevealed = false
  walkthrough = WALKTHROUGH
  status: 'ONGOING' | 'FINISHED' | 'CANCELED' = 'ONGOING'
  attemptsLeft = 3
  accusationStartedAt: string | undefined
  accused: string[] = []
  notes: Note[] = []
  evidences: { id: string; name: string; stageId: string; stageNumber: number; documentUrl: string }[] = []
  members: Member[] = [{ id: 'm-lead', investigationId: INVESTIGATION_ID, role: 'LEAD', registeredAt: '2026-12-06T18:00:00Z' }]
  /** Per-path overrides: `failures['POST /v1/api/investigations'] = { status: 500, code: 'BOOM' }`. */
  failures: Record<string, { status: number; code: string } | undefined> = {}
  calls: { method: string; path: string; body?: unknown; auth?: string; seat?: string }[] = []
  /** Hint for the display seat cookie: seat routes need a registered member. */
  seats = new Set<string>()
  /** Catalogue cases bought in this test (POST …/catalogue/cases/{id}/purchase), added to the archive. */
  bought: string[] = []

  private page: Page
  constructor(page: Page) {
    this.page = page
  }

  state() {
    const st = STAGES[this.stage]
    return {
      id: INVESTIGATION_ID,
      caseId: CASE_ID,
      status: this.status,
      startedAt: '2026-12-06T18:00:00Z',
      hintsUsed: this.revealedHints,
      accusationAttemptsLeft: this.attemptsLeft,
      ...(this.accusationStartedAt ? { accusationStartedAt: this.accusationStartedAt } : {}),
      accusedCharacters: this.accused,
      currentStage: {
        id: `s${this.stage + 1}`,
        number: this.stage + 1,
        title: st.title,
        totalStages: STAGES.length,
        isLastStage: this.stage === STAGES.length - 1,
        challenge: this.stage === STAGES.length - 1 ? { type: 'culpritSelection' } : { type: 'question', text: st.text },
        hints: st.hints.map((text, i) => ({ id: `h${this.stage}-${i + 1}`, number: i + 1, text, revealed: i < this.revealedHints })),
        solutionRevealed: this.solutionRevealed,
        ...(this.solutionRevealed ? { solution: st.solution, ...(this.stage === 0 ? { walkthrough: this.walkthrough.join('\n') } : {}) } : {}),
      },
    }
  }

  /** Detective seats never see unrevealed hints, the last stage's solution or the lead-only counters. */
  detectiveState() {
    const s = this.state()
    const { solution, walkthrough, solutionRevealed, ...stage } = s.currentStage as typeof s.currentStage & { solution?: string; walkthrough?: string }
    const revealed = stage.isLastStage ? {} : { solution, walkthrough, solutionRevealed }
    const { hintsUsed: _h, accusationAttemptsLeft: _a, accusationStartedAt: _t, accusedCharacters: _c, ...rest } = s as typeof s & { accusationStartedAt?: string }
    void _h
    void _a
    void _t
    void _c
    return { ...rest, currentStage: { ...stage, ...revealed, hints: stage.hints.filter((h) => h.revealed) } }
  }

  /** Pushes a server-sent event to every open stream (see installEventSource). */
  async emit(type: string, payload: Record<string, unknown> = {}, replayed = false) {
    await this.page.evaluate(
      ([t, p, r]) => (window as unknown as { __sse: { emit: (t: string, d: object) => void } }).__sse.emit(t as string, { sequence: Date.now(), replayed: r, payload: p as object }),
      [type, payload, replayed] as const,
    )
  }

  async install() {
    await installEventSource(this.page)
    await this.page.route('**/v1/api/**', (route) => this.handle(route))
  }

  private json(route: Route, body: unknown, status = 200) {
    return route.fulfill({ status, json: body as object })
  }

  private async handle(route: Route) {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    const method = req.method()
    const body = req.postData() ? JSON.parse(req.postData()!) : undefined
    this.calls.push({ method, path, body, auth: req.headers()['authorization'], seat: url.searchParams.get('seat') ?? undefined })
    const fail = this.failures[`${method} ${path}`]
    if (fail) return this.json(route, { code: fail.code }, fail.status)
    const err = (status: number, code: string) => this.json(route, { code }, status)
    // Like the real API: a seat read must say which of the browser's seat cookies it acts as.
    const seat = url.searchParams.get('seat')
    if (method === 'GET' && SEAT_PATHS.test(path) && !['lead', 'display', 'detective'].includes(seat ?? '')) return err(401, 'UNAUTHORIZED')

    if (method === 'POST' && path === '/v1/api/users') return this.json(route, { id: 'u1', email: 'lead@example.com', givenName: 'Lucía' })
    if (method === 'GET' && path === '/v1/api/cases')
      return this.json(route, [
        ...this.bought.map((ref) => ({ id: `case-${ref}`, caseReference: ref, catalogueCaseId: CATALOGUE.find((c) => c.caseReference === ref)!.id, title: CATALOGUE.find((c) => c.caseReference === ref)!.title, purchasedAt: '2026-12-11T10:00:00Z', coverUrl: '' })),
        { id: CASE_ID, caseReference: 'c1', catalogueCaseId: CATALOGUE[0].id, title: 'El último tren a Chamartín', purchasedAt: '2026-11-21T18:30:00Z', coverUrl: '' },
        { id: '2c1e7cde-ccfe-4c3e-8c6e-bc9e0cce5cfe', caseReference: 'c2', catalogueCaseId: CATALOGUE[1].id, title: 'Veneno en el Teatro Real', purchasedAt: '2026-10-03T10:00:00Z', coverUrl: '' },
      ])
    if (method === 'GET' && path === '/v1/api/catalogue/cases') {
      return this.json(route, CATALOGUE.map(({ synopsis: _synopsis, ...summary }) => (void _synopsis, summary)))
    }
    const detail = method === 'GET' && path.match(/^\/v1\/api\/catalogue\/cases\/([^/]+)$/)
    if (detail) {
      const item = CATALOGUE.find((c) => c.id === detail[1])
      return item ? this.json(route, item) : err(404, 'CATALOGUE_CASE_NOT_FOUND')
    }
    const purchase = method === 'POST' && path.match(/^\/v1\/api\/catalogue\/cases\/([^/]+)\/purchase$/)
    if (purchase) {
      const ref = CATALOGUE.find((c) => c.id === purchase[1])?.caseReference
      if (!ref) return err(404, 'CATALOGUE_CASE_NOT_FOUND')
      const already = ref === 'c1' || ref === 'c2' || this.bought.includes(ref)
      if (!already) this.bought.push(ref)
      return this.json(route, { id: `case-${ref}` }, already ? 200 : 201)
    }
    if (method === 'POST' && path === '/v1/api/investigations')
      return this.json(route, { id: INVESTIGATION_ID, caseId: (body as { caseId: string }).caseId, userId: 'u1', displayCode: DISPLAY_CODE, status: 'ONGOING', startedAt: '2026-12-06T18:00:00Z', progress: { stage: 's1', hintsUsed: 0 } })
    if (method === 'POST' && path.endsWith('/members/lead')) return this.json(route, this.members[0])
    if (method === 'POST' && path.endsWith('/members/display')) {
      if ((body as { displayCode: string }).displayCode !== DISPLAY_CODE) return err(404, 'INVESTIGATION_NOT_JOINABLE')
      this.seats.add('DISPLAY')
      return this.json(route, { id: 'm-display', investigationId: INVESTIGATION_ID, role: 'DISPLAY', registeredAt: '2026-12-06T18:02:00Z' })
    }
    if (method === 'POST' && path.endsWith('/members/detective')) {
      if ((body as { inviteCode: string }).inviteCode !== INVITE_CODE) return err(404, 'INVESTIGATION_NOT_JOINABLE')
      this.seats.add('DETECTIVE')
      const m: Member = { id: `m-d${this.members.length}`, investigationId: INVESTIGATION_ID, role: 'DETECTIVE', name: 'Zorro Veloz', registeredAt: '2026-12-06T18:05:00Z' }
      this.members.push(m)
      return this.json(route, m)
    }
    if (method === 'POST' && path.endsWith('/invite-code')) return this.json(route, { code: INVITE_CODE, expiresAt: new Date(Date.now() + 600_000).toISOString() })
    if (method === 'GET' && path.endsWith('/members')) return this.json(route, this.members)
    if (method === 'DELETE' && /\/members\/[^/]+$/.test(path)) {
      this.members = this.members.filter((m) => m.id !== path.split('/').pop())
      return route.fulfill({ status: 204 })
    }
    if (method === 'GET' && /\/investigations\/[^/]+$/.test(path)) {
      // As the API: nobody can read a canceled investigation, not even its Lead.
      if (this.status === 'CANCELED') return err(401, 'UNAUTHORIZED')
      return this.json(route, seat === 'detective' ? this.detectiveState() : this.state())
    }
    if (method === 'GET' && path.endsWith('/evidences')) return this.json(route, this.evidences)
    if (method === 'GET' && path.endsWith('/phone')) return this.json(route, { entries: [] })
    if (method === 'GET' && path.endsWith('/characters')) return this.json(route, CHARACTERS)
    if (method === 'GET' && path.endsWith('/board')) {
      const general = this.notes.filter((n) => !n.characterId).map(({ id, text }) => ({ id, text }))
      const byChar = CHARACTERS.map((c) => ({ characterId: c.id, name: c.name, notes: this.notes.filter((n) => n.characterId === c.id).map(({ id, text }) => ({ id, text })) })).filter((c) => c.notes.length)
      return this.json(route, { generalNotes: general, characterNotes: byChar })
    }
    if (method === 'POST' && path.endsWith('/board/notes')) {
      const n = body as { noteId: string; text: string; characterId?: string }
      this.notes.push({ id: n.noteId, text: n.text, characterId: n.characterId })
      return route.fulfill({ status: 204 })
    }
    if (method === 'PATCH' && /\/board\/notes\//.test(path)) {
      const n = this.notes.find((x) => x.id === path.split('/').pop())
      if (n) n.text = (body as { text: string }).text
      return route.fulfill({ status: 204 })
    }
    if (method === 'DELETE' && /\/board\/notes\//.test(path)) {
      this.notes = this.notes.filter((x) => x.id !== path.split('/').pop())
      return route.fulfill({ status: 204 })
    }
    if (method === 'POST' && /\/hints\/[^/]+\/reveal$/.test(path)) {
      this.revealedHints += 1
      return route.fulfill({ status: 204 })
    }
    if (method === 'POST' && /\/stages\/[^/]+\/reveal$/.test(path)) {
      this.solutionRevealed = true
      return route.fulfill({ status: 204 })
    }
    if (method === 'POST' && /\/stages\/[^/]+\/unlock$/.test(path)) {
      if (this.stage < STAGES.length - 1) {
        this.stage += 1
        this.revealedHints = 0
        this.solutionRevealed = false
      }
      return route.fulfill({ status: 204 })
    }
    if (method === 'POST' && path.endsWith('/accusation/start')) {
      if (this.status !== 'ONGOING') return err(409, 'INVESTIGATION_ALREADY_FINISHED')
      if (this.stage < STAGES.length - 1) return err(409, 'STAGE_NOT_FINAL')
      if (!this.accusationStartedAt) {
        this.accusationStartedAt = '2026-12-06T19:00:00Z'
        await route.fulfill({ status: 204 })
        // The real API tells the display only; the fake pushes it to every stream and the apps ignore it where it does not apply.
        await this.emit('accusation.started')
        return
      }
      return route.fulfill({ status: 204 })
    }
    if (method === 'GET' && path.endsWith('/culprit')) {
      if (this.status !== 'FINISHED') return err(409, 'INVESTIGATION_NOT_FINISHED')
      return this.json(route, { culprit: { id: CULPRIT, name: 'Don Aurelio' }, walkthrough: STAGES[STAGES.length - 1].solution })
    }
    if (method === 'POST' && path.endsWith('/solve')) {
      if (this.stage < STAGES.length - 1) return err(409, 'STAGE_NOT_FINAL')
      const characterId = (body as { characterId: string }).characterId
      await route.fulfill({ status: 204 })
      // Like the real API, the outcome travels only on the event stream.
      if (characterId === CULPRIT) {
        this.status = 'FINISHED'
        await this.emit('accusation.succeeded', { characterId })
        await this.emit('investigation.ended')
      } else if (--this.attemptsLeft === 0) {
        this.accused.push(characterId)
        this.status = 'FINISHED'
        await this.emit('accusation.attemptsExhausted', { characterId })
        await this.emit('investigation.ended')
      } else {
        this.accused.push(characterId)
        await this.emit('accusation.failed', { characterId, attemptsLeft: this.attemptsLeft })
      }
      return
    }
    if (method === 'POST' && path.endsWith('/abandon')) {
      this.status = 'CANCELED'
      return route.fulfill({ status: 204 })
    }
    return err(501, `E2E_UNHANDLED_${method}_${path}`)
  }
}

/** Replaces EventSource with a driver the test controls through `window.__sse`. */
export async function installEventSource(page: Page) {
  await page.addInitScript(() => {
    type Listener = (e: MessageEvent<string>) => void
    const sources: FakeES[] = []
    class FakeES {
      static CLOSED = 2
      readyState = 0
      onopen: (() => void) | null = null
      onerror: (() => void) | null = null
      listeners = new Map<string, Listener>()
      url: string
      constructor(url: string) {
        this.url = url
        sources.push(this)
        setTimeout(() => {
          this.readyState = 1
          this.onopen?.()
        }, 0)
      }
      addEventListener(t: string, fn: Listener) {
        this.listeners.set(t, fn)
      }
      close() {
        this.readyState = 2
      }
    }
    ;(window as unknown as { EventSource: unknown }).EventSource = FakeES
    ;(window as unknown as { __sse: unknown }).__sse = {
      urls: () => sources.map((s) => s.url),
      emit: (type: string, data: object) => sources.forEach((s) => s.readyState === 1 && s.listeners.get(type)?.({ data: JSON.stringify(data) } as MessageEvent<string>)),
      drop: () => sources.forEach((s) => { s.readyState = 2; s.onerror?.() }),
    }
  })
}
