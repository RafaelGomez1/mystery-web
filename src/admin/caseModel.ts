/**
 * The body of POST /v1/api/catalogue/cases as the admin editor holds it. The backend also takes genre, difficulty,
 * players, durationMinutes and synopsis, which `src/api/schema.d.ts` does not describe yet, so the shape lives here.
 */
export type Sender = { type: 'known'; character: string } | { type: 'unknown'; label: string }
export type Trigger =
  | { type: 'stageUnlocked'; stage: string }
  | { type: 'hintRevealed'; stage: string; hint: string }
  | { type: 'solutionRevealed'; stage: string }
export type Content = { type: 'text'; text: string } | { type: 'image'; key: string } | { type: 'voiceNote'; key: string }
export type PhoneAction =
  | { type: 'message'; sender: Sender; content: Content }
  | { type: 'call'; caller: Sender; recording: string }
export type PhoneEvent = { id: string; trigger: Trigger; delaySeconds: number; action: PhoneAction }
export type Hint = { id: string; number: number; text: string }
export type Evidence = { id: string; name: string }
export type Challenge =
  | { type: 'question'; text: string; solution: string; walkthrough?: string }
  | { type: 'culpritSelection'; culprit: string; walkthrough: string }
export type Stage = {
  id: string
  number: number
  title: string
  challenge: Challenge
  hints: Hint[]
  evidences?: Evidence[]
}
export type Character = { id: string; name: string }
export type CaseBody = {
  title: string
  price: { amountMinor: number; currency: string }
  genre: string
  difficulty: string
  players: { min: number; max: number }
  durationMinutes: number
  synopsis: string
  stages: Stage[]
  characters: Character[]
  phoneEvents: PhoneEvent[]
}

export const newId = () => crypto.randomUUID()

export function blankStage(number: number): Stage {
  return {
    id: newId(),
    number,
    title: '',
    challenge: { type: 'question', text: '', solution: '' },
    hints: [],
    evidences: [],
  }
}

export function sampleCase(): CaseBody {
  const characters = ['Ada Blackwood', 'Bob Harlow', 'Clara Finch', 'Desmond Hale', 'Eleanor Voss'].map((name) => ({
    id: newId(),
    name,
  }))
  const hint = (number: number, text: string): Hint => ({ id: newId(), number, text })
  const arrival: Stage = {
    id: newId(),
    number: 1,
    title: 'The arrival',
    challenge: { type: 'question', text: 'Who rang the bell at midnight?', solution: 'The butler', walkthrough: 'The bell wire was cut from inside the pantry.\nOnly the butler had the pantry key.' },
    hints: [hint(1, 'Look at the guest list'), hint(2, 'Count the umbrellas by the door')],
    evidences: [
      { id: newId(), name: 'Guest list' },
      { id: newId(), name: 'Wet umbrella' },
    ],
  }
  const accusation: Stage = {
    id: newId(),
    number: 2,
    title: 'The accusation',
    challenge: {
      type: 'culpritSelection',
      culprit: characters[0].id,
      walkthrough: 'Ada forged the will, locked the study and framed the butler',
    },
    hints: [hint(1, 'Who gains the most from the will?')],
    evidences: [],
  }
  return {
    title: 'Murder at Blackwood Manor',
    price: { amountMinor: 1999, currency: 'EUR' },
    genre: 'MURDER',
    difficulty: 'MEDIUM',
    players: { min: 2, max: 6 },
    durationMinutes: 90,
    synopsis: 'A storm traps the guests of Blackwood Manor with a body in the study. Somebody at the table is lying.',
    stages: [arrival, accusation],
    characters,
    phoneEvents: [
      {
        id: newId(),
        trigger: { type: 'stageUnlocked', stage: arrival.id },
        delaySeconds: 5,
        action: { type: 'message', sender: { type: 'known', character: characters[1].id }, content: { type: 'text', text: 'Did you see who just arrived?' } },
      },
    ],
  }
}

/** Gives every stage its position (1..N) and every hint its position within the stage. */
export function renumber(body: CaseBody): CaseBody {
  return {
    ...body,
    stages: body.stages.map((stage, index) => ({
      ...stage,
      number: index + 1,
      hints: stage.hints.map((hint, position) => ({ ...hint, number: position + 1 })),
    })),
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads JSON text into a body. Only the outer shape is checked here; `validateCase` reports the content. */
export function parseCaseBody(text: string): { ok: true; body: CaseBody } | { ok: false; error: string } {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON' }
  }
  if (!isRecord(value)) return { ok: false, error: 'The body must be a JSON object' }
  for (const key of ['stages', 'characters', 'phoneEvents'] as const) {
    if (!Array.isArray(value[key])) return { ok: false, error: `"${key}" must be a list` }
  }
  if (!isRecord(value.price) || !isRecord(value.players)) return { ok: false, error: '"price" and "players" must be objects' }
  return { ok: true, body: value as unknown as CaseBody }
}

/** A question may go without a walkthrough, but then the Display shows only its answer: worth a flag, not a problem. */
export const lacksWalkthrough = ({ challenge }: Stage): boolean => challenge.type === 'question' && !challenge.walkthrough?.trim()

/** The business rules the API enforces, so most failures show before the request. */
export function validateCase(body: CaseBody): string[] {
  const problems: string[] = []
  const blank = (value: unknown) => typeof value !== 'string' || value.trim() === ''
  if (blank(body.title)) problems.push('The title is empty.')
  if (!Number.isInteger(body.price.amountMinor) || body.price.amountMinor <= 0) problems.push('The price must be above zero.')
  if (!/^[A-Za-z]{3}$/.test(body.price.currency ?? '')) problems.push('The currency must be a 3-letter ISO code.')
  if (blank(body.genre)) problems.push('The genre is empty.')
  if (blank(body.difficulty)) problems.push('The difficulty is empty.')
  if (!(body.players.min >= 1) || !(body.players.max >= body.players.min)) problems.push('Players: the minimum is at least 1 and the maximum is not below it.')
  if (!(body.durationMinutes > 0)) problems.push('The duration must be above zero.')
  if (blank(body.synopsis)) problems.push('The synopsis is empty.')
  if (body.stages.length === 0) problems.push('The case needs at least one stage.')
  if (body.characters.length === 0) problems.push('The case needs at least one character.')
  if (body.characters.some((character) => blank(character.name))) problems.push('A character has no name.')
  body.stages.forEach((stage, index) => {
    const label = `Stage ${index + 1}`
    const last = index === body.stages.length - 1
    if (blank(stage.title)) problems.push(`${label} has no title.`)
    const challenge = stage.challenge
    if (challenge.type === 'culpritSelection') {
      if (!last) problems.push(`${label} is a culprit selection but is not the last stage.`)
      else if (!body.characters.some((character) => character.id === challenge.culprit)) problems.push(`${label}: pick the culprit among the characters.`)
      if (blank(challenge.walkthrough)) problems.push(`${label}: the walkthrough is empty.`)
    } else {
      if (last) problems.push('The last stage must be the culprit selection.')
      if (blank(challenge.text) || blank(challenge.solution)) problems.push(`${label}: the question and its solution are required.`)
      if (challenge.walkthrough !== undefined && blank(challenge.walkthrough)) problems.push(`${label}: the walkthrough is blank; write it or leave it empty.`)
    }
    if (stage.hints.some((hint) => blank(hint.text))) problems.push(`${label} has an empty hint.`)
    if ((stage.evidences ?? []).some((evidence) => blank(evidence.name))) problems.push(`${label} has an unnamed evidence.`)
  })
  body.phoneEvents.forEach((event, index) => {
    const label = `Phone event ${index + 1}`
    const stage = body.stages.find((candidate) => candidate.id === event.trigger.stage)
    if (!stage) problems.push(`${label}: its trigger points to a stage that does not exist.`)
    else if (event.trigger.type === 'hintRevealed' && !stage.hints.some((hint) => hint.id === (event.trigger as { hint: string }).hint)) {
      problems.push(`${label}: its trigger points to a hint that does not exist.`)
    }
    if (!(event.delaySeconds >= 0)) problems.push(`${label}: the delay cannot be negative.`)
    const sender = event.action.type === 'message' ? event.action.sender : event.action.caller
    if (sender.type === 'known' && !body.characters.some((character) => character.id === sender.character)) problems.push(`${label}: the sender is not a character of the case.`)
    if (sender.type === 'unknown' && blank(sender.label)) problems.push(`${label}: the unknown sender needs a label.`)
  })
  return problems
}

export type DocumentKind = 'cover' | 'character' | 'evidence' | 'phone'
export type DocumentTarget = { kind: DocumentKind; targetId?: string; label: string; detail?: string }

export function describeEvent(event: PhoneEvent, body: CaseBody): string {
  const sender = event.action.type === 'message' ? event.action.sender : event.action.caller
  const who = sender.type === 'known' ? (body.characters.find((c) => c.id === sender.character)?.name ?? 'Unknown character') : sender.label
  const what =
    event.action.type === 'call' ? 'call' : event.action.content.type === 'text' ? 'text' : event.action.content.type === 'image' ? 'image' : 'voice note'
  return `${event.action.type === 'call' ? 'Call' : 'Message'} · ${who} · ${what}`
}

/** What the Documents tab can upload to, read from the body (the API cannot return a stored case). */
export function documentTargets(body: CaseBody | undefined): DocumentTarget[] {
  const targets: DocumentTarget[] = [{ kind: 'cover', label: 'Cover' }]
  if (!body) return targets
  for (const character of body.characters) targets.push({ kind: 'character', targetId: character.id, label: character.name })
  for (const stage of body.stages) {
    for (const evidence of stage.evidences ?? []) {
      targets.push({ kind: 'evidence', targetId: evidence.id, label: evidence.name, detail: `Stage ${stage.number}` })
    }
  }
  body.phoneEvents.forEach((event, index) => {
    targets.push({ kind: 'phone', targetId: event.id, label: describeEvent(event, body), detail: `Event ${index + 1}` })
  })
  return targets
}
