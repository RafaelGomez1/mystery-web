/** Sample data for `VITE_PREVIEW_MOCK=true` (design review and browser tests without a backend or Auth0). */
import { ApiError } from '../api/client'
import type {
  BoardNotes,
  CaseSummary,
  CasePurchased,
  CatalogueCase,
  CatalogueCaseDetail,
  PhoneEntry,
  Character,
  Evidence,
  StageHint,
  InviteCode,
  InvestigationResponse,
  InvestigationState,
  Intro,
  IntroStage,
  MemberResponse,
  UserResponse,
} from '../api/client'

function cover(accent: string, title: string, subtitle: string): string {
  // Data URIs must be percent-encoded: a raw "%" or "#" in the SVG breaks decoding and shows a broken image.
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400">` +
    `<rect width="300" height="400" fill="#171717"/>` +
    `<rect y="250" width="300" height="150" fill="${accent}"/>` +
    `<circle cx="215" cy="130" r="46" fill="none" stroke="${accent}" stroke-width="8"/>` +
    `<path d="M247 163l38 46" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>` +
    `<text x="24" y="318" font-family="League Gothic, Arial Narrow, sans-serif" font-size="50" fill="#0f0f0f" letter-spacing="2">${title}</text>` +
    `<text x="24" y="372" font-family="League Gothic, Arial Narrow, sans-serif" font-size="44" fill="#0f0f0f" letter-spacing="2">${subtitle}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const previewCases: CaseSummary[] = [
  { id: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', caseReference: 'c1', catalogueCaseId: 'a1000000-0000-4000-8000-000000000001', title: 'El último tren a Chamartín', genre: 'MISSING_PERSON', durationMinutes: 90, purchasedAt: '2026-11-21T18:30:00Z', coverUrl: cover('#e8c547', 'ÚLTIMO', 'TREN') },
  { id: '2c1e7cde-ccfe-4c3e-8c6e-bc9e0cce5cfe', caseReference: 'c2', catalogueCaseId: 'a1000000-0000-4000-8000-000000000002', title: 'Veneno en el Teatro Real', genre: 'MURDER', durationMinutes: 120, purchasedAt: '2026-10-03T10:00:00Z', coverUrl: cover('#d4d4d4', 'VENENO', 'TEATRO REAL') },
  { id: '3d2f8def-ddff-4d4f-9d7f-cdaf0ddf6dff', caseReference: 'c3', catalogueCaseId: 'a1000000-0000-4000-8000-000000000003', title: 'La herencia de los Villaverde', genre: 'THEFT', durationMinutes: 120, purchasedAt: '2026-08-14T09:15:00Z', coverUrl: cover('#a3a3a3', 'LA HERENCIA', 'VILLAVERDE') },
]

const SYNOPSIS_TRAIN =
  'Madrid, diciembre de 1961. El expreso nocturno de Irún llega a Chamartín con un vagón cama cerrado por dentro y un pasajero que ya no respira. El revisor jura que nadie entró ni salió en toda la noche.\n\n' +
  'Tenéis hasta que el tren vuelva a salir para reconstruir el viaje: quién subió en Ávila, quién cambió de compartimento y qué llevaba la maleta que nadie reclama.'

/** The live catalogue as each case's own endpoint sends it. `c1` and `c2` are already in the Lead's archive (`previewCases`). */
export const previewCatalogueDetails: CatalogueCaseDetail[] = [
  { id: 'a1000000-0000-4000-8000-000000000001', caseReference: 'c1', title: 'El último tren a Chamartín', price: { amountMinor: 1299, currency: 'EUR' }, coverUrl: cover('#e8c547', 'ÚLTIMO', 'TREN'), genre: 'MISSING_PERSON', players: { min: 3, max: 6 }, durationMinutes: 90, difficulty: 'EASY', synopsis: SYNOPSIS_TRAIN },
  { id: 'a1000000-0000-4000-8000-000000000002', caseReference: 'c2', title: 'Veneno en el Teatro Real', price: { amountMinor: 1499, currency: 'EUR' }, coverUrl: cover('#d4d4d4', 'VENENO', 'TEATRO REAL'), genre: 'MURDER', players: { min: 4, max: 8 }, durationMinutes: 120, difficulty: 'MEDIUM', synopsis: 'La noche del estreno, la soprano cae fulminada en el segundo acto. En el camerino hay seis tazas de té y una sola nota sin firmar.' },
  { id: 'a1000000-0000-4000-8000-000000000004', caseReference: 'NBLA0451', title: 'Niebla en el puerto', price: { amountMinor: 1699, currency: 'EUR' }, coverUrl: cover('#7a8a90', 'NIEBLA', 'EN EL PUERTO'), genre: 'MURDER', players: { min: 4, max: 6 }, durationMinutes: 150, difficulty: 'HARD', synopsis: 'Vigo, noviembre de 1954. La sirena del muelle de Bouzas suena a las tres de la madrugada y, cuando la niebla se levanta, el capataz Anselmo Ferreira aparece flotando junto a la grúa número cuatro. El parte oficial habla de un accidente. Su hija no se lo cree.\n\nTenéis una noche para reconstruir lo que pasó entre la taberna, la lonja y el carguero «Santa Comba», que zarpa al amanecer. Seis personas tenían motivos y casi todas mienten por algo más pequeño que un asesinato.\n\nUn caso largo, con muchas pistas cruzadas, para grupos que disfrutan atando cabos.' },
  { id: 'a1000000-0000-4000-8000-000000000005', caseReference: 'HB313XQ7', title: 'Habitación 313', price: { amountMinor: 1499, currency: 'EUR' }, coverUrl: cover('#b8954a', 'HABITACIÓN', '313'), genre: 'KIDNAPPING', players: { min: 3, max: 5 }, durationMinutes: 120, difficulty: 'MEDIUM', synopsis: 'Un hotel de carretera, una tormenta y una habitación que el recepcionista asegura que lleva años cerrada.' },
  // A case whose cover has not been uploaded (an empty URL) and without a synopsis yet.
  { id: 'a1000000-0000-4000-8000-000000000006', caseReference: 'TLNU8832', title: 'Telón: la última función', price: { amountMinor: 1699, currency: 'EUR' }, coverUrl: '', genre: 'THEFT', players: { min: 3, max: 6 }, durationMinutes: 90, difficulty: 'MEDIUM', synopsis: '' },
]

/** The live catalogue as the list sends it: every case without its synopsis. */
export const previewCatalogue: CatalogueCase[] = previewCatalogueDetails.map(({ synopsis: _synopsis, ...summary }) => {
  void _synopsis
  return summary
})

/** Preview detail read: a case that is not live is `404`, like the API. */
export function previewFindCatalogueCase(catalogueCaseId: string): CatalogueCaseDetail {
  const item = previewCatalogueDetails.find((c) => c.id === catalogueCaseId)
  if (!item) throw new ApiError(404, 'CATALOGUE_CASE_NOT_FOUND')
  return item
}



/** Preview purchase: adds a copy to the archive the first time, like the API. */
export function previewBuyCase(catalogueCaseId: string): CasePurchased {
  const owned = previewCases.find((c) => c.catalogueCaseId === catalogueCaseId)
  if (owned) return { id: owned.id }
  const item = previewCatalogue.find((c) => c.id === catalogueCaseId)
  if (!item) throw new ApiError(404, 'CATALOGUE_CASE_NOT_FOUND')
  const { caseReference } = item
  const id = `b${previewCases.length}000000-0000-4000-8000-${caseReference.padStart(12, '0').slice(-12).toLowerCase()}`
  previewCases.unshift({ id, caseReference, catalogueCaseId: item.id, title: item.title, genre: item.genre, durationMinutes: item.durationMinutes, purchasedAt: new Date().toISOString(), coverUrl: item.coverUrl })
  return { id }
}

export const previewUser: UserResponse = { id: 'u1', email: 'lead@example.com', givenName: 'Lucía' }

const INVESTIGATION_ID = '9f8e7d6c-1111-4222-8333-444455556666'

export const previewInvestigation = (caseId: string): InvestigationResponse => ({
  id: INVESTIGATION_ID,
  caseId,
  userId: 'u1',
  displayCode: '04817352',
  status: 'ONGOING',
  startedAt: new Date().toISOString(),
  progress: { stage: 's1', hintsUsed: 0 },
})

export const previewMember = (investigationId: string): MemberResponse => ({
  id: 'm-lead',
  investigationId,
  role: 'LEAD',
  registeredAt: new Date().toISOString(),
})

/** Preview only: any 8-digit code that is not the sample code is "not joinable", like the real API. */
export const previewDisplayMember = (displayCode: string): MemberResponse => {
  if (displayCode !== '04817352') throw new ApiError(404, 'INVESTIGATION_NOT_JOINABLE')
  return { id: 'm-display', investigationId: INVESTIGATION_ID, role: 'DISPLAY', registeredAt: new Date().toISOString() }
}

/** Preview only: the sample invite code (see previewInviteCode) joins; any other code is "not joinable". */
const PREVIEW_INVITE = 'preview-invite-code-not-a-real-secret'
let detectiveCount = 0
export const previewDetectiveMember = (inviteCode: string): MemberResponse => {
  if (inviteCode !== PREVIEW_INVITE) throw new ApiError(404, 'INVESTIGATION_NOT_JOINABLE')
  const names = ['Zorro Veloz', 'Lince Astuto', 'Búho Sereno', 'Gato Callado']
  const name = names[detectiveCount++ % names.length]
  return { id: `m-detective-${detectiveCount}`, investigationId: INVESTIGATION_ID, role: 'DETECTIVE', name, registeredAt: new Date().toISOString() }
}

/** What a detective's seat gets from the real API: revealed hints only, no total, no solution on the last stage. */
export function forDetective(state: InvestigationState): InvestigationState {
  const stage = state.currentStage
  if (!stage || stage.kind === 'INTRO') return state
  const { solution, walkthrough, solutionRevealed, ...rest } = stage
  const revealed = stage.isLastStage ? {} : { solution, walkthrough, solutionRevealed }
  // Detectives get neither the accusation phase nor who was already ruled out (see docs/plan.md).
  const { accusationStartedAt: _started, accusedCharacters: _accused, ...visible } = state
  void _started
  void _accused
  return { ...visible, currentStage: { ...rest, ...revealed, hints: (stage.hints ?? []).filter((h) => h.revealed) } } as InvestigationState
}

/** Preview only: simulated server-sent events (see src/preview/console.ts). */
export const previewBus = new EventTarget()

export const previewInviteCode = (): InviteCode => ({
  code: PREVIEW_INVITE,
  expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
})

const initialMembers = (investigationId: string): MemberResponse[] => [
  { id: 'm-lead', investigationId, role: 'LEAD', registeredAt: '2026-12-06T18:00:00Z' },
  { id: 'm-display', investigationId, role: 'DISPLAY', registeredAt: '2026-12-06T18:02:00Z' },
  { id: 'm-d1', investigationId, role: 'DETECTIVE', name: 'Zorro Veloz', registeredAt: '2026-12-06T18:05:00Z' },
  { id: 'm-d2', investigationId, role: 'DETECTIVE', name: 'Lince Astuto', registeredAt: '2026-12-06T18:06:00Z' },
]

/** A tiny stateful game so the stage controls can be demoed without a backend. */
function document_(label: string, hue: number): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'><rect width='400' height='300' fill='hsl(${hue} 30% 88%)'/>` +
    `<rect x='24' y='24' width='352' height='252' fill='none' stroke='hsl(${hue} 25% 40%)' stroke-width='3' stroke-dasharray='8 6'/>` +
    `<text x='200' y='150' text-anchor='middle' font-family='serif' font-size='28' fill='hsl(${hue} 30% 22%)'>${label}</text></svg>`
  return `data:image/svg+xml;utf8,${svg.replace(/#/g, '%23')}`
}

const STAGES = [
  { title: 'La llamada de madrugada', text: 'Alguien avisó a la policía a las 3:12. ¿Desde qué teléfono se hizo la llamada?', hints: ['Mira la hora del registro.', 'La cabina estaba junto al andén.', 'El número empieza por 91.'], solution: 'Desde la cabina del andén 4.', walkthrough: 'El registro marca la llamada a las 3:12, tres minutos antes de que llegara el tren: quien llamó ya estaba en la estación.\nLa única cabina con un número que empieza por 91 es la del andén 4, junto a la taquilla.' },
  { title: 'El andén vacío', text: 'El tren llegó sin un solo pasajero a bordo, pero el billete de Elvira fue validado a las 2:58. ¿Quién pudo validarlo por ella y por qué razón querría hacerlo precisamente esa noche?', hints: ['Fíjate en la cartera encontrada.', 'El revisor no estaba de servicio.', 'Hay una segunda llave en el abrigo.'], solution: 'Fue el jefe de estación, que tenía su abono.', walkthrough: 'El revisor no estaba de servicio esa noche, así que nadie más podía tocar la validadora.\nLa segunda llave del abrigo abre el cuarto del jefe de estación, donde estaba el abono de Elvira.' },
  {
    title: 'Quién fue',
    text: '',
    hints: [],
    solution: 'Fue Don Aurelio, el jefe de estación.',
    walkthrough:
      'La llamada de las 3:12 salió de la cabina del andén 4, a diez pasos del cuarto del jefe de estación. Don Aurelio dijo que dormía en casa; la llave de ese cuarto estaba en su abrigo.\n' +
      'Esa noche el revisor no estaba de servicio, así que nadie más podía tocar la validadora. El billete de Elvira se validó a las 2:58 con el abono que Don Aurelio guardaba en su cuarto.\n' +
      'Elvira había descubierto que él vendía abonos falsos y pensaba contarlo a la compañía. Don Aurelio validó su billete para que pareciera que había subido al último tren, y llamó a la policía para que buscaran en el andén y no en la estación.',
  },
]
const EVIDENCES: (Evidence & { stageNumber: number })[] = [
  { id: 'e1', name: 'Registro de llamadas', stageId: 's1', stageNumber: 1, documentUrl: document_('Registro de llamadas', 30) },
  { id: 'e2', name: 'Nota en la cabina', stageId: 's1', stageNumber: 1, documentUrl: document_('Nota en la cabina', 200) },
  { id: 'e3', name: 'Billete validado', stageId: 's2', stageNumber: 2, documentUrl: document_('Billete validado', 340) },
  { id: 'e4', name: 'Cartera de Elvira', stageId: 's2', stageNumber: 2, documentUrl: document_('Cartera de Elvira', 20) },
  { id: 'e5', name: 'Plano de la estación', stageId: 's3', stageNumber: 3, documentUrl: document_('Plano de la estación', 150) },
]

/**
 * Preview only: the opening scene (intro). Off by default, so the sample game starts on stage 2 as always.
 * Opt in with `?intro=` on any preview page: `not_started` (waiting for the Lead), `started` (the film plays on
 * the Display) or `started_no_url` (started but the video is unavailable). `?intro=off` goes back to the default.
 * Persisted in localStorage, so reloads and the other tabs (Lead, Display, Detective) share it; a change made in
 * one tab is announced to the others with the same events the API sends (`investigation.introStarted`,
 * `stage.unlocked`). Finishing it lands on stage 1.
 */
export type PreviewIntro = 'off' | 'not_started' | 'started' | 'started_no_url'
const INTRO_KEY = 'mystery.preview.intro'
const INTRO_MODES: PreviewIntro[] = ['off', 'not_started', 'started', 'started_no_url']
/** A few seconds of placeholder film (public/preview-intro.mp4) for the preview and the browser tests. */
export const PREVIEW_INTRO_URL = '/preview-intro.mp4'
const readIntro = (): PreviewIntro => {
  const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem(INTRO_KEY)
  return INTRO_MODES.find((m) => m === stored) ?? 'off'
}
const writeIntro = (mode: PreviewIntro) => {
  if (typeof localStorage !== 'undefined') localStorage.setItem(INTRO_KEY, mode)
}
const emitPreview = (type: string) =>
  previewBus.dispatchEvent(new CustomEvent('event', { detail: { type, replayed: false, payload: {} } }))
if (typeof window !== 'undefined') {
  const asked = new URLSearchParams(window.location.search).get('intro')
  const mode = INTRO_MODES.find((m) => m === asked)
  if (mode) writeIntro(mode)
  // Another tab moved the scene: tell this one like the stream would.
  window.addEventListener('storage', (e) => {
    if (e.key !== INTRO_KEY) return
    if (e.newValue === 'started' || e.newValue === 'started_no_url') emitPreview('investigation.introStarted')
    if (e.newValue === 'off') {
      // The scene ended in another tab: this tab's sample game opens on stage 1 too, like the one that finished it.
      if (e.oldValue && e.oldValue !== 'off') toFirstStage()
      emitPreview('stage.unlocked')
    }
  })
}
/** After the scene: the sample game starts over on stage 1, nothing revealed. */
function toFirstStage() {
  stageIndex = 0
  revealedHints = 0
  solutionRevealed = false
}

let stageIndex = 1
let revealedHints = 1
let solutionRevealed = false
let status: 'ONGOING' | 'FINISHED' | 'CANCELED' = 'ONGOING'
let attemptsLeft = 3
let accusationStartedAt: string | undefined
let accused: string[] = []
const CULPRIT = 'c3'

export const previewGame = {
  state(id: string): InvestigationState {
    const intro = readIntro()
    if (intro !== 'off') {
      const currentStage: IntroStage = { kind: 'INTRO', id: 's0', title: 'La escena inicial', phase: intro === 'not_started' ? 'NOT_STARTED' : 'STARTED' }
      return { id, caseId: previewCases[0].id, status, startedAt: new Date().toISOString(), hintsUsed: 0, accusationAttemptsLeft: attemptsLeft, accusedCharacters: [], currentStage } as InvestigationState
    }
    const st = STAGES[stageIndex]
    const hints: StageHint[] = st.hints.map((text, i) => ({ id: `h${stageIndex}-${i + 1}`, number: i + 1, text, revealed: i < revealedHints }))
    return {
      id,
      caseId: previewCases[0].id,
      status,
      startedAt: new Date().toISOString(),
      hintsUsed: revealedHints,
      accusationAttemptsLeft: attemptsLeft,
      ...(accusationStartedAt ? { accusationStartedAt } : {}),
      accusedCharacters: accused,
      currentStage: {
        id: `s${stageIndex + 1}`,
        number: stageIndex + 1,
        title: st.title,
        totalStages: STAGES.length,
        isLastStage: stageIndex === STAGES.length - 1,
        challenge: stageIndex === STAGES.length - 1 ? { type: 'culpritSelection' } : { type: 'question', text: st.text },
        hints,
        solutionRevealed,
        ...(solutionRevealed ? { solution: st.solution, ...(st.walkthrough ? { walkthrough: st.walkthrough } : {}) } : {}),
      },
    } as InvestigationState
  },
  solve(characterId: string) {
    if (status !== 'ONGOING') throw new ApiError(409, 'INVESTIGATION_ALREADY_FINISHED')
    if (stageIndex < STAGES.length - 1) throw new ApiError(409, 'STAGE_NOT_FINAL')
    if (accused.includes(characterId)) throw new ApiError(409, 'CHARACTER_ALREADY_ACCUSED')
    if (characterId === CULPRIT) status = 'FINISHED'
    else {
      accused = [...accused, characterId]
      attemptsLeft -= 1
      if (attemptsLeft === 0) status = 'FINISHED'
    }
  },
  startAccusation() {
    if (status !== 'ONGOING') throw new ApiError(409, 'INVESTIGATION_ALREADY_FINISHED')
    if (stageIndex < STAGES.length - 1) throw new ApiError(409, 'STAGE_NOT_FINAL')
    accusationStartedAt ??= new Date().toISOString()
  },
  /** Like the real API: every seat reads it once the investigation is finished, solved or with the attempts used up. */
  culprit() {
    if (status !== 'FINISHED') throw new ApiError(409, 'INVESTIGATION_NOT_FINISHED')
    const who = previewCharacters.find((c) => c.id === CULPRIT)
    return { culprit: { id: CULPRIT, name: who?.name ?? '' }, walkthrough: STAGES[STAGES.length - 1].walkthrough }
  },
  /** Preview and tests: jump to the last stage, optionally with the accusation phase already open. */
  jumpToLastStage(opts: { started?: boolean; accused?: string[] } = {}) {
    stageIndex = STAGES.length - 1
    revealedHints = 0
    solutionRevealed = true
    status = 'ONGOING'
    accused = opts.accused ?? []
    attemptsLeft = 3 - accused.length
    accusationStartedAt = opts.started ? new Date().toISOString() : undefined
  },
  abandon() {
    status = 'CANCELED'
  },
  evidences: (): Evidence[] => EVIDENCES.filter((e) => e.stageNumber <= stageIndex + 1),
  revealHint(hintId: string) {
    const n = Number(hintId.split('-')[1])
    if (n === revealedHints + 1) revealedHints = n
  },
  revealSolution() {
    solutionRevealed = true
  },
  /** Lead: start the scene. Idempotent, like the API; with the intro off (already finished) it changes nothing. */
  startIntro() {
    if (readIntro() !== 'not_started') return
    writeIntro('started')
    emitPreview('investigation.introStarted')
  },
  /** Display or Lead: the scene is over. Idempotent; the first stage unlocks. */
  finishIntro() {
    if (readIntro() === 'off') return
    writeIntro('off')
    toFirstStage()
    emitPreview('stage.unlocked')
  },
  /** Display read. `url` only while started, and not in the `started_no_url` mode (video unavailable). */
  intro(): Intro {
    const intro = readIntro()
    if (intro === 'off') return { phase: 'FINISHED' }
    if (intro === 'not_started') return { phase: 'NOT_STARTED' }
    return intro === 'started' ? { phase: 'STARTED', url: PREVIEW_INTRO_URL } : { phase: 'STARTED' }
  },
  unlock() {
    if (readIntro() !== 'off') throw new ApiError(409, 'INTRO_NOT_FINISHED')
    if (stageIndex < STAGES.length - 1) {
      stageIndex += 1
      revealedHints = 0
      solutionRevealed = false
    }
  },
}

let members: MemberResponse[] | undefined
export const previewMemberStore = {
  list(investigationId: string): MemberResponse[] {
    members ??= initialMembers(investigationId)
    return [...members]
  },
  remove(memberId: string) {
    members = (members ?? []).filter((m) => m.id !== memberId)
  },
}

function portrait(hue: number, initials: string): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 260'><rect width='200' height='260' fill='hsl(${hue} 25% 30%)'/>` +
    `<circle cx='100' cy='100' r='44' fill='hsl(${hue} 30% 62%)'/><path d='M30 260c6-62 38-84 70-84s64 22 70 84z' fill='hsl(${hue} 30% 62%)'/>` +
    `<text x='100' y='112' text-anchor='middle' font-family='serif' font-size='34' fill='hsl(${hue} 30% 16%)'>${initials}</text></svg>`
  return `data:image/svg+xml;utf8,${svg.replace(/#/g, '%23')}`
}

export const previewCharacters: Character[] = [
  { id: 'c1', name: 'Elvira Montes', imageUrl: portrait(20, 'EM') },
  { id: 'c2', name: 'Ramón el revisor', imageUrl: portrait(200, 'RR') },
  { id: 'c3', name: 'Don Aurelio', imageUrl: portrait(120, 'DA') },
  { id: 'c4', name: 'Mercedes Ortiz', imageUrl: portrait(330, 'MO') },
]

const board = {
  general: [{ id: 'n1', text: 'La llamada se hizo a las 3:12, justo antes de que llegara el tren.' }],
  byCharacter: [
    { characterId: 'c1', name: 'Elvira Montes', notes: [{ id: 'n2', text: 'Su billete se validó a las 2:58.' }, { id: 'n3', text: 'Nadie la vio subir.' }] },
    { characterId: 'c2', name: 'Ramón el revisor', notes: [{ id: 'n4', text: 'No estaba de servicio esa noche.' }] },
  ],
}

export const previewBoard = {
  read(): BoardNotes {
    return {
      generalNotes: board.general.map((n) => ({ ...n })),
      characterNotes: board.byCharacter.filter((c) => c.notes.length > 0).map((c) => ({ ...c, notes: c.notes.map((n) => ({ ...n })) })),
    }
  },
  add(note: { noteId: string; text: string; characterId?: string }) {
    if (!note.characterId) {
      if (!board.general.some((n) => n.id === note.noteId)) board.general.push({ id: note.noteId, text: note.text })
      return
    }
    let group = board.byCharacter.find((c) => c.characterId === note.characterId)
    if (!group) {
      group = { characterId: note.characterId, name: previewCharacters.find((c) => c.id === note.characterId)?.name ?? '', notes: [] }
      board.byCharacter.push(group)
    }
    if (!group.notes.some((n) => n.id === note.noteId)) group.notes.push({ id: note.noteId, text: note.text })
  },
  edit(noteId: string, text: string) {
    for (const n of [...board.general, ...board.byCharacter.flatMap((c) => c.notes)]) if (n.id === noteId) n.text = text
  },
  remove(noteId: string) {
    board.general = board.general.filter((n) => n.id !== noteId)
    for (const c of board.byCharacter) c.notes = c.notes.filter((n) => n.id !== noteId)
  },
}

const t0 = Date.now()
const at = (minAgo: number) => new Date(t0 - minAgo * 60000).toISOString()
export const previewPhone: PhoneEntry[] = [
  { type: 'message', number: 1, phoneEventId: 'p1', receivedAt: at(42), sender: { type: 'unknown', label: 'Número desconocido' }, content: { type: 'text', text: 'Sé lo que pasó en el andén 4. Mira en la taquilla.' } },
  { type: 'call', number: 2, phoneEventId: 'p2', receivedAt: at(30), caller: { type: 'known', characterId: 'c2', name: 'Ramón el revisor' }, recording: 'k2', audioUrl: 'data:audio/mpeg;base64,' },
  { type: 'message', number: 3, phoneEventId: 'p3', receivedAt: at(12), sender: { type: 'known', characterId: 'c1', name: 'Elvira Montes' }, content: { type: 'voiceNote', key: 'k3', audioUrl: 'data:audio/mpeg;base64,' } },
  { type: 'message', number: 4, phoneEventId: 'p4', receivedAt: at(3), sender: { type: 'known', characterId: 'c4', name: 'Mercedes Ortiz' }, content: { type: 'image', key: 'k4' } },
] as PhoneEntry[]
