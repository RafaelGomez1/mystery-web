import { describe, expect, it } from 'vitest'
import { blankStage, describeEvent, documentTargets, lacksWalkthrough, parseCaseBody, renumber, sampleCase, validateCase, type CaseBody } from './caseModel'

const clone = (body: CaseBody): CaseBody => JSON.parse(JSON.stringify(body)) as CaseBody

describe('sampleCase', () => {
  it('is valid and makes unique ids', () => {
    const body = sampleCase()
    expect(validateCase(body)).toEqual([])
    expect(body.stages.some(lacksWalkthrough)).toBe(false)
    expect(sampleCase().characters[0].id).not.toBe(body.characters[0].id)
  })
})

describe('validateCase', () => {
  const problemsFor = (change: (body: CaseBody) => void) => {
    const body = clone(sampleCase())
    change(body)
    return validateCase(body)
  }

  it('flags empty text fields and a bad price', () => {
    const problems = problemsFor((body) => {
      body.title = ' '
      body.genre = ''
      body.difficulty = ''
      body.synopsis = ''
      body.price = { amountMinor: 0, currency: 'EU' }
      body.players = { min: 0, max: 0 }
      body.durationMinutes = 0
    })
    expect(problems).toEqual(
      expect.arrayContaining([
        'The title is empty.',
        'The price must be above zero.',
        'The currency must be a 3-letter ISO code.',
        'The genre is empty.',
        'The difficulty is empty.',
        'The synopsis is empty.',
        'The duration must be above zero.',
        'Players: the minimum is at least 1 and the maximum is not below it.',
      ]),
    )
  })

  it('needs a stage, a character and a culprit selection last', () => {
    expect(problemsFor((body) => (body.stages = []))).toContain('The case needs at least one stage.')
    expect(problemsFor((body) => (body.characters = []))).toContain('The case needs at least one character.')
    expect(problemsFor((body) => body.stages.pop())).toContain('The last stage must be the culprit selection.')
    expect(
      problemsFor((body) => {
        body.stages.push(blankStage(3))
      }),
    ).toEqual(expect.arrayContaining(['Stage 2 is a culprit selection but is not the last stage.']))
  })

  it('checks the culprit, the walkthrough, questions, hints and evidence', () => {
    const problems = problemsFor((body) => {
      const last = body.stages[1]
      if (last.challenge.type === 'culpritSelection') {
        last.challenge.culprit = 'missing'
        last.challenge.walkthrough = ''
      }
      body.stages[0].title = ''
      body.stages[0].challenge = { type: 'question', text: '', solution: '' }
      body.stages[0].hints[0].text = ''
      body.stages[0].evidences = [{ id: 'e', name: '' }]
      body.characters[1].name = ''
    })
    expect(problems).toEqual(
      expect.arrayContaining([
        'Stage 2: pick the culprit among the characters.',
        'Stage 2: the walkthrough is empty.',
        'Stage 1 has no title.',
        'Stage 1: the question and its solution are required.',
        'Stage 1 has an empty hint.',
        'Stage 1 has an unnamed evidence.',
        'A character has no name.',
      ]),
    )
  })

  it('takes a question with or without a walkthrough, but not a blank one', () => {
    const withWalkthrough = (walkthrough?: string) =>
      problemsFor((body) => (body.stages[0].challenge = { type: 'question', text: '?', solution: '!', walkthrough }))
    const blankOne = 'Stage 1: the walkthrough is blank; write it or leave it empty.'
    expect(withWalkthrough()).not.toContain(blankOne)
    expect(withWalkthrough('Step one')).not.toContain(blankOne)
    expect(withWalkthrough('  ')).toContain(blankOne)
  })

  it('checks phone events against the stages, hints and characters', () => {
    const problems = problemsFor((body) => {
      body.phoneEvents = [
        { id: 'a', trigger: { type: 'stageUnlocked', stage: 'nope' }, delaySeconds: -1, action: { type: 'call', caller: { type: 'known', character: 'nobody' }, recording: 'x' } },
        { id: 'b', trigger: { type: 'hintRevealed', stage: body.stages[0].id, hint: 'nope' }, delaySeconds: 0, action: { type: 'message', sender: { type: 'unknown', label: '' }, content: { type: 'text', text: 'hi' } } },
      ]
    })
    expect(problems).toEqual(
      expect.arrayContaining([
        'Phone event 1: its trigger points to a stage that does not exist.',
        'Phone event 1: the delay cannot be negative.',
        'Phone event 1: the sender is not a character of the case.',
        'Phone event 2: its trigger points to a hint that does not exist.',
        'Phone event 2: the unknown sender needs a label.',
      ]),
    )
  })
})

describe('lacksWalkthrough', () => {
  it('flags a question without one, and leaves the culprit selection to validateCase', () => {
    const [question, accusation] = sampleCase().stages
    const withText = (walkthrough?: string) => ({ ...question, challenge: { type: 'question' as const, text: '?', solution: '!', walkthrough } })
    expect(lacksWalkthrough(withText())).toBe(true)
    expect(lacksWalkthrough(withText('  '))).toBe(true)
    expect(lacksWalkthrough(withText('Step one'))).toBe(false)
    expect(lacksWalkthrough({ ...accusation, challenge: { type: 'culpritSelection', culprit: 'c', walkthrough: '' } })).toBe(false)
  })
})

describe('parseCaseBody', () => {
  it('accepts a body and rejects bad shapes', () => {
    expect(parseCaseBody(JSON.stringify(sampleCase())).ok).toBe(true)
    expect(parseCaseBody('{')).toMatchObject({ ok: false })
    expect(parseCaseBody('[]')).toEqual({ ok: false, error: 'The body must be a JSON object' })
    expect(parseCaseBody('{"stages":[],"characters":[]}')).toEqual({ ok: false, error: '"phoneEvents" must be a list' })
    expect(parseCaseBody('{"stages":[],"characters":[],"phoneEvents":[]}')).toEqual({ ok: false, error: '"price" and "players" must be objects' })
  })
})

describe('renumber, documentTargets and describeEvent', () => {
  it('numbers stages and hints from 1', () => {
    const body = clone(sampleCase())
    body.stages.reverse()
    body.stages[0].hints.reverse()
    const numbered = renumber(body)
    expect(numbered.stages.map((stage) => stage.number)).toEqual([1, 2])
    expect(numbered.stages[1].hints.map((hint) => hint.number)).toEqual([1, 2])
  })

  it('lists only the cover for an unknown body, everything for a known one', () => {
    expect(documentTargets(undefined)).toEqual([{ kind: 'cover', label: 'Cover' }])
    const body = sampleCase()
    const kinds = documentTargets(body).map((target) => target.kind)
    expect(kinds.filter((kind) => kind === 'character')).toHaveLength(5)
    expect(kinds.filter((kind) => kind === 'evidence')).toHaveLength(2)
    expect(kinds.filter((kind) => kind === 'phone')).toHaveLength(1)
  })

  it('describes message, call and unknown senders', () => {
    const body = sampleCase()
    const [event] = body.phoneEvents
    expect(describeEvent(event, body)).toBe('Message · Bob Harlow · text')
    expect(describeEvent({ ...event, action: { type: 'call', caller: { type: 'unknown', label: 'Blocked' }, recording: 'k' } }, body)).toBe('Call · Blocked · call')
    expect(describeEvent({ ...event, action: { type: 'message', sender: { type: 'known', character: 'x' }, content: { type: 'image', key: 'k' } } }, body)).toBe('Message · Unknown character · image')
    expect(describeEvent({ ...event, action: { type: 'message', sender: { type: 'unknown', label: 'U' }, content: { type: 'voiceNote', key: 'k' } } }, body)).toBe('Message · U · voice note')
  })
})
