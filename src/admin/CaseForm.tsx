import { ChevronRight, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { blankStage, lacksWalkthrough, newId, renumber, type CaseBody, type Stage } from './caseModel'
import { PhoneEventsEditor } from './PhoneEventsEditor'
import { Field } from './ui'

type Props = { body: CaseBody; onChange: (body: CaseBody) => void }

const GENRES = ['MURDER', 'THEFT', 'DISAPPEARANCE']
const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD']

const toNumber = (value: string) => (value === '' ? 0 : Number(value))

/** The structured editor. Read-only callers wrap it in a disabled fieldset. */
export function CaseForm({ body, onChange }: Props) {
  const set = (patch: Partial<CaseBody>) => onChange({ ...body, ...patch })
  const setStage = (index: number, stage: Stage) => onChange({ ...body, stages: body.stages.map((s, i) => (i === index ? stage : s)) })
  const lastIndex = body.stages.length - 1

  return (
    <>
      <section className="adm-group">
        <div className="adm-group__head">
          <h2>Basics</h2>
        </div>
        <div className="adm-grid">
          <Field label="Title" wide>
            {(id) => <input id={id} className="adm-input" value={body.title} onChange={(e) => set({ title: e.target.value })} />}
          </Field>
          <Field label="Price" hint={`Minor units: ${body.price.amountMinor} = ${(body.price.amountMinor / 100).toFixed(2)} ${body.price.currency}`}>
            {(id) => (
              <div className="adm-pair">
                <input id={id} className="adm-input adm-mono" inputMode="numeric" value={body.price.amountMinor} onChange={(e) => set({ price: { ...body.price, amountMinor: toNumber(e.target.value) } })} />
                <input className="adm-input adm-mono" aria-label="Currency" maxLength={3} value={body.price.currency} onChange={(e) => set({ price: { ...body.price, currency: e.target.value.toUpperCase() } })} />
              </div>
            )}
          </Field>
          <Field label="Genre">
            {(id) => (
              <>
                <input id={id} className="adm-input" list="adm-genres" value={body.genre} onChange={(e) => set({ genre: e.target.value })} />
                <datalist id="adm-genres">
                  {GENRES.map((genre) => (
                    <option key={genre} value={genre} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Difficulty">
            {(id) => (
              <>
                <input id={id} className="adm-input" list="adm-difficulties" value={body.difficulty} onChange={(e) => set({ difficulty: e.target.value })} />
                <datalist id="adm-difficulties">
                  {DIFFICULTIES.map((difficulty) => (
                    <option key={difficulty} value={difficulty} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Players">
            {(id) => (
              <div className="adm-pair adm-pair--even">
                <input id={id} aria-label="Minimum players" className="adm-input adm-mono" inputMode="numeric" value={body.players.min} onChange={(e) => set({ players: { ...body.players, min: toNumber(e.target.value) } })} />
                <input aria-label="Maximum players" className="adm-input adm-mono" inputMode="numeric" value={body.players.max} onChange={(e) => set({ players: { ...body.players, max: toNumber(e.target.value) } })} />
              </div>
            )}
          </Field>
          <Field label="Duration (min)">
            {(id) => <input id={id} className="adm-input adm-mono" inputMode="numeric" value={body.durationMinutes} onChange={(e) => set({ durationMinutes: toNumber(e.target.value) })} />}
          </Field>
          <Field label="Synopsis" wide>
            {(id) => <textarea id={id} className="adm-input" rows={3} value={body.synopsis} onChange={(e) => set({ synopsis: e.target.value })} />}
          </Field>
        </div>
      </section>

      <section className="adm-group">
        <div className="adm-group__head">
          <h2>
            Stages <span className="adm-count">{body.stages.length}</span>
          </h2>
          <span className="adm-hint">The last stage must be the culprit selection.</span>
        </div>
        {body.stages.map((stage, index) => (
          <details className="adm-stage" key={stage.id} open={index === 0}>
            <summary>
              <ChevronRight className="adm-icon adm-chev" aria-hidden="true" />
              <span className="adm-stage__n">{stage.number}</span>
              <b>{stage.title || 'Untitled stage'}</b>
              {lacksWalkthrough(stage) ? (
                <span className="adm-chip adm-chip--flag">
                  <TriangleAlert className="adm-icon adm-icon--sm" aria-hidden="true" />
                  No walkthrough
                </span>
              ) : null}
              <span className={`adm-chip${stage.challenge.type === 'culpritSelection' ? ' adm-chip--live' : ''}`}>{stage.challenge.type === 'question' ? 'Question' : 'Culprit selection'}</span>
            </summary>
            <div className="adm-stage__body">
              <div className="adm-grid">
                <Field label={`Stage ${stage.number} title`}>{(id) => <input id={id} className="adm-input" value={stage.title} onChange={(e) => setStage(index, { ...stage, title: e.target.value })} />}</Field>
                <Field label={`Stage ${stage.number} challenge`}>
                  {(id) => (
                    <select
                      id={id}
                      className="adm-input"
                      value={stage.challenge.type}
                      onChange={(e) =>
                        setStage(index, { ...stage, challenge: e.target.value === 'question' ? { type: 'question', text: '', solution: '' } : { type: 'culpritSelection', culprit: body.characters[0]?.id ?? '', walkthrough: '' } })
                      }
                    >
                      <option value="question">Question</option>
                      <option value="culpritSelection">Culprit selection</option>
                    </select>
                  )}
                </Field>
                {stage.challenge.type === 'question' ? (
                  <>
                    <Field label={`Stage ${stage.number} question`} wide>
                      {(id) => <input id={id} className="adm-input" value={stage.challenge.type === 'question' ? stage.challenge.text : ''} onChange={(e) => stage.challenge.type === 'question' && setStage(index, { ...stage, challenge: { ...stage.challenge, text: e.target.value } })} />}
                    </Field>
                    <Field label={`Stage ${stage.number} solution`} wide>
                      {(id) => <input id={id} className="adm-input" value={stage.challenge.type === 'question' ? stage.challenge.solution : ''} onChange={(e) => stage.challenge.type === 'question' && setStage(index, { ...stage, challenge: { ...stage.challenge, solution: e.target.value } })} />}
                    </Field>
                    <Field label={`Stage ${stage.number} walkthrough (optional)`} hint={lacksWalkthrough(stage) ? 'Without it, the Display shows only the answer.' : undefined} wide>
                      {/* Absent when empty: the API refuses a blank one. */}
                      {(id) => <textarea id={id} aria-describedby={lacksWalkthrough(stage) ? `${id}-hint` : undefined} className="adm-input" rows={3} placeholder="How the solution is reached, one paragraph per line. Up to about 400 characters fits the shared screen." value={stage.challenge.type === 'question' ? (stage.challenge.walkthrough ?? '') : ''} onChange={(e) => stage.challenge.type === 'question' && setStage(index, { ...stage, challenge: { ...stage.challenge, walkthrough: e.target.value || undefined } })} />}
                    </Field>
                  </>
                ) : (
                  <>
                    <Field label={`Stage ${stage.number} culprit`}>
                      {(id) => (
                        <select id={id} className="adm-input" value={stage.challenge.type === 'culpritSelection' ? stage.challenge.culprit : ''} onChange={(e) => stage.challenge.type === 'culpritSelection' && setStage(index, { ...stage, challenge: { ...stage.challenge, culprit: e.target.value } })}>
                          {body.characters.map((character) => (
                            <option key={character.id} value={character.id}>
                              {character.name || 'Unnamed'}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                    <Field label={`Stage ${stage.number} walkthrough`} wide>
                      {(id) => <textarea id={id} className="adm-input" rows={2} value={stage.challenge.type === 'culpritSelection' ? stage.challenge.walkthrough : ''} onChange={(e) => stage.challenge.type === 'culpritSelection' && setStage(index, { ...stage, challenge: { ...stage.challenge, walkthrough: e.target.value } })} />}
                    </Field>
                  </>
                )}
              </div>
              <div className="adm-mini">
                <span className="adm-label">Hints</span>
                {stage.hints.map((hint, position) => (
                  <div className="adm-mini__row" key={hint.id}>
                    <span className="adm-mono">{hint.number}</span>
                    <input className="adm-input" aria-label={`Stage ${stage.number} hint ${hint.number}`} value={hint.text} onChange={(e) => setStage(index, { ...stage, hints: stage.hints.map((h, i) => (i === position ? { ...h, text: e.target.value } : h)) })} />
                    <button type="button" className="adm-iconbtn" aria-label={`Remove stage ${stage.number} hint ${hint.number}`} onClick={() => onChange(renumber({ ...body, stages: body.stages.map((s, i) => (i === index ? { ...s, hints: s.hints.filter((_, k) => k !== position) } : s)) }))}>
                      <Trash2 className="adm-icon" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <button type="button" className="adm-btn adm-btn--sm adm-self-start" onClick={() => onChange(renumber({ ...body, stages: body.stages.map((s, i) => (i === index ? { ...s, hints: [...s.hints, { id: newId(), number: 0, text: '' }] } : s)) }))}>
                  <Plus className="adm-icon" aria-hidden="true" />
                  Add hint to stage {stage.number}
                </button>
              </div>
              <div className="adm-mini">
                <span className="adm-label">Evidence</span>
                {(stage.evidences ?? []).map((evidence, position) => (
                  <div className="adm-mini__row" key={evidence.id}>
                    <span className="adm-mono">{position + 1}</span>
                    <input className="adm-input" aria-label={`Stage ${stage.number} evidence ${position + 1}`} value={evidence.name} onChange={(e) => setStage(index, { ...stage, evidences: (stage.evidences ?? []).map((v, i) => (i === position ? { ...v, name: e.target.value } : v)) })} />
                    <button type="button" className="adm-iconbtn" aria-label={`Remove stage ${stage.number} evidence ${position + 1}`} onClick={() => setStage(index, { ...stage, evidences: (stage.evidences ?? []).filter((_, k) => k !== position) })}>
                      <Trash2 className="adm-icon" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <button type="button" className="adm-btn adm-btn--sm adm-self-start" onClick={() => setStage(index, { ...stage, evidences: [...(stage.evidences ?? []), { id: newId(), name: '' }] })}>
                  <Plus className="adm-icon" aria-hidden="true" />
                  Add evidence to stage {stage.number}
                </button>
              </div>
              <button type="button" className="adm-btn adm-btn--sm adm-btn--danger adm-self-start" onClick={() => onChange(renumber({ ...body, stages: body.stages.filter((_, i) => i !== index) }))}>
                <Trash2 className="adm-icon" aria-hidden="true" />
                Remove stage {stage.number}
              </button>
            </div>
          </details>
        ))}
        <button type="button" className="adm-btn adm-btn--sm adm-self-start" onClick={() => onChange(renumber({ ...body, stages: [...body.stages, blankStage(lastIndex + 2)] }))}>
          <Plus className="adm-icon" aria-hidden="true" />
          Add stage
        </button>
      </section>

      <section className="adm-group">
        <div className="adm-group__head">
          <h2>
            Characters <span className="adm-count">{body.characters.length}</span>
          </h2>
        </div>
        <div className="adm-people">
          {body.characters.map((character, index) => {
            const culprit = body.stages.some((stage) => stage.challenge.type === 'culpritSelection' && stage.challenge.culprit === character.id)
            return (
              <div className={`adm-person${culprit ? ' is-culprit' : ''}`} key={character.id}>
                <input className="adm-input" aria-label={`Character ${index + 1} name`} value={character.name} onChange={(e) => set({ characters: body.characters.map((c, i) => (i === index ? { ...c, name: e.target.value } : c)) })} />
                {culprit ? <span className="adm-chip adm-chip--live">Culprit</span> : null}
                <button type="button" className="adm-iconbtn" aria-label={`Remove character ${index + 1}`} onClick={() => set({ characters: body.characters.filter((_, i) => i !== index) })}>
                  <Trash2 className="adm-icon" aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>
        <button type="button" className="adm-btn adm-btn--sm adm-self-start" onClick={() => set({ characters: [...body.characters, { id: newId(), name: '' }] })}>
          <Plus className="adm-icon" aria-hidden="true" />
          Add character
        </button>
      </section>

      <section className="adm-group">
        <div className="adm-group__head">
          <h2>
            Phone events <span className="adm-count">{body.phoneEvents.length}</span>
          </h2>
        </div>
        <PhoneEventsEditor body={body} onChange={onChange} />
      </section>
    </>
  )
}
