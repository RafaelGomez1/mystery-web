import { describe, expect, it } from 'vitest'
import { announcementKey, codeFromHash, marksCaseAsNew, outcomeFor } from './detectiveModel'

const live = (type: string) => ({ type, replayed: false })

describe('marksCaseAsNew', () => {
  it('marks the Case tab when a stage or hint changes while another tab is open', () => {
    expect(marksCaseAsNew(live('stage.hintRevealed'), 'characters', false)).toBe(true)
    expect(marksCaseAsNew(live('stage.unlocked'), 'characters', false)).toBe(true)
  })
  it('stays quiet when the Case is open, both sections are visible, or the event was replayed', () => {
    expect(marksCaseAsNew(live('stage.hintRevealed'), 'case', false)).toBe(false)
    expect(marksCaseAsNew(live('stage.hintRevealed'), 'characters', true)).toBe(false)
    expect(marksCaseAsNew({ type: 'stage.hintRevealed', replayed: true }, 'characters', false)).toBe(false)
  })
  it('ignores events that are not about the case', () => {
    expect(marksCaseAsNew(live('member.joined'), 'characters', false)).toBe(false)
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
  })
})
