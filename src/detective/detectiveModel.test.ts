import { describe, expect, it } from 'vitest'
import { announcementKey, codeFromHash, marksEvidenceAsNew, outcomeFor } from './detectiveModel'

const live = (type: string) => ({ type, replayed: false })

describe('marksEvidenceAsNew', () => {
  it('marks the Evidencias tab when a stage or hint changes while Sospechosos is open', () => {
    expect(marksEvidenceAsNew(live('stage.hintRevealed'), 'suspects')).toBe(true)
    expect(marksEvidenceAsNew(live('stage.unlocked'), 'suspects')).toBe(true)
  })
  it('stays quiet when Evidencias is open or the event was replayed', () => {
    expect(marksEvidenceAsNew(live('stage.hintRevealed'), 'evidence')).toBe(false)
    expect(marksEvidenceAsNew({ type: 'stage.hintRevealed', replayed: true }, 'suspects')).toBe(false)
  })
  it('ignores events that are not about the stage', () => {
    expect(marksEvidenceAsNew(live('member.joined'), 'suspects')).toBe(false)
  })
})

describe('announcementKey and outcomeFor', () => {
  it('say nothing for a replayed event', () => {
    const replayed = { type: 'accusation.failed', replayed: true, payload: { characterId: 'c1' } }
    expect(announcementKey(replayed)).toBeNull()
    expect(outcomeFor(replayed)).toBeNull()
  })
  it('turn a wrong accusation into a stamp for the accused character, with no attempts left', () => {
    const out = outcomeFor({ type: 'accusation.attemptsExhausted', replayed: false, payload: { characterId: 'c2' } })
    expect(out).toEqual({ kind: 'wrong', characterId: 'c2' })
    expect(announcementKey(live('stage.hintRevealed'))).toBe('detective.announce.hint')
  })
  it('announces each live event type, and nothing for unrelated ones', () => {
    expect(announcementKey(live('stage.unlocked'))).toBe('detective.announce.stage')
    expect(announcementKey(live('stage.solutionRevealed'))).toBe('detective.announce.solution')
    expect(announcementKey(live('accusation.failed'))).toBe('detective.announce.wrong')
    expect(announcementKey(live('accusation.attemptsExhausted'))).toBe('detective.announce.wrong')
    expect(announcementKey(live('accusation.succeeded'))).toBe('detective.announce.solved')
    expect(announcementKey(live('board.noteAdded'))).toBeNull()
  })
  it('leaves the accused undefined when the payload has no string characterId', () => {
    expect(outcomeFor({ type: 'accusation.failed', replayed: false, payload: { characterId: 3 } })).toEqual({ kind: 'wrong', characterId: undefined })
  })
  it('shows case closed on success and nothing for other events', () => {
    expect(outcomeFor({ type: 'accusation.succeeded', replayed: false, payload: {} })?.kind).toBe('solved')
    expect(outcomeFor({ type: 'stage.unlocked', replayed: false, payload: {} })).toBeNull()
  })
})

describe('codeFromHash', () => {
  it('reads and decodes the code, keeping a plus sign', () => {
    expect(codeFromHash('#code=abc%2Fdef+ghi')).toBe('abc/def+ghi')
  })
  it('returns undefined when there is no code', () => {
    expect(codeFromHash('')).toBeUndefined()
    expect(codeFromHash('#other=1')).toBeUndefined()
    expect(codeFromHash('#code=')).toBeUndefined()
    expect(codeFromHash('#code')).toBeUndefined()
  })
  it('finds the code among other parameters and keeps an equals sign inside it', () => {
    expect(codeFromHash('#a=1&code=x=y%3D&b=2')).toBe('x=y=')
  })
  it('returns undefined for malformed percent-encoding', () => {
    expect(codeFromHash('#code=%E0%A4%A')).toBeUndefined()
  })
})
