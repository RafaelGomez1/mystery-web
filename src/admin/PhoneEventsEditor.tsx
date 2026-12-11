import { Plus, Trash2 } from 'lucide-react'
import { describeEvent, newId, type CaseBody, type PhoneAction, type PhoneEvent, type Sender, type Trigger } from './caseModel'
import { Field } from './ui'

type Props = { body: CaseBody; onChange: (body: CaseBody) => void }

const senderOf = (action: PhoneAction): Sender => (action.type === 'message' ? action.sender : action.caller)

export function PhoneEventsEditor({ body, onChange }: Props) {
  const setEvent = (index: number, event: PhoneEvent) =>
    onChange({ ...body, phoneEvents: body.phoneEvents.map((candidate, i) => (i === index ? event : candidate)) })
  const firstStage = body.stages[0]

  const add = () => {
    if (!firstStage) return
    onChange({
      ...body,
      phoneEvents: [
        ...body.phoneEvents,
        {
          id: newId(),
          trigger: { type: 'stageUnlocked', stage: firstStage.id },
          delaySeconds: 0,
          action: { type: 'message', sender: { type: 'unknown', label: 'Unknown number' }, content: { type: 'text', text: '' } },
        },
      ],
    })
  }

  return (
    <div className="adm-stack">
      {body.phoneEvents.map((event, index) => {
        const stage = body.stages.find((candidate) => candidate.id === event.trigger.stage)
        const sender = senderOf(event.action)
        const setSender = (next: Sender) =>
          setEvent(index, { ...event, action: event.action.type === 'message' ? { ...event.action, sender: next } : { ...event.action, caller: next } })
        const setTrigger = (type: Trigger['type'], stageId: string) => {
          const target = body.stages.find((candidate) => candidate.id === stageId)
          if (type === 'hintRevealed') setEvent(index, { ...event, trigger: { type, stage: stageId, hint: target?.hints[0]?.id ?? '' } })
          else setEvent(index, { ...event, trigger: { type, stage: stageId } })
        }
        return (
          <details className="adm-stage" key={event.id}>
            <summary>
              <span className="adm-stage__n">{index + 1}</span>
              <b>{describeEvent(event, body)}</b>
              <span className="adm-chip">{event.delaySeconds} s</span>
            </summary>
            <div className="adm-stage__body">
              <div className="adm-grid">
                <Field label="Trigger">
                  {(id) => (
                    <select id={id} className="adm-input" value={event.trigger.type} onChange={(e) => setTrigger(e.target.value as Trigger['type'], event.trigger.stage)}>
                      <option value="stageUnlocked">Stage unlocked</option>
                      <option value="hintRevealed">Hint revealed</option>
                      <option value="solutionRevealed">Solution revealed</option>
                    </select>
                  )}
                </Field>
                <Field label="Stage">
                  {(id) => (
                    <select id={id} className="adm-input" value={stage?.id ?? ''} onChange={(e) => setTrigger(event.trigger.type, e.target.value)}>
                      {stage ? null : <option value="">Missing stage</option>}
                      {body.stages.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.number} · {candidate.title || 'Untitled'}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                {event.trigger.type === 'hintRevealed' ? (
                  <Field label="Hint">
                    {(id) => (
                      <select id={id} className="adm-input" value={event.trigger.type === 'hintRevealed' ? event.trigger.hint : ''} onChange={(e) => setEvent(index, { ...event, trigger: { type: 'hintRevealed', stage: event.trigger.stage, hint: e.target.value } })}>
                        {(stage?.hints ?? []).map((hint) => (
                          <option key={hint.id} value={hint.id}>
                            {hint.number} · {hint.text || 'Empty'}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                ) : null}
                <Field label="Delay (s)">
                  {(id) => <input id={id} className="adm-input adm-mono" type="number" min={0} value={event.delaySeconds} onChange={(e) => setEvent(index, { ...event, delaySeconds: Number(e.target.value) })} />}
                </Field>
                <Field label="Action">
                  {(id) => (
                    <select
                      id={id}
                      className="adm-input"
                      value={event.action.type}
                      onChange={(e) =>
                        setEvent(index, {
                          ...event,
                          action: e.target.value === 'call' ? { type: 'call', caller: sender, recording: '' } : { type: 'message', sender, content: { type: 'text', text: '' } },
                        })
                      }
                    >
                      <option value="message">Message</option>
                      <option value="call">Call</option>
                    </select>
                  )}
                </Field>
                <Field label="Sender">
                  {(id) => (
                    <select id={id} className="adm-input" value={sender.type} onChange={(e) => setSender(e.target.value === 'known' ? { type: 'known', character: body.characters[0]?.id ?? '' } : { type: 'unknown', label: 'Unknown number' })}>
                      <option value="known">Character</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  )}
                </Field>
                {sender.type === 'known' ? (
                  <Field label="Character">
                    {(id) => (
                      <select id={id} className="adm-input" value={sender.character} onChange={(e) => setSender({ type: 'known', character: e.target.value })}>
                        {body.characters.map((character) => (
                          <option key={character.id} value={character.id}>
                            {character.name || 'Unnamed'}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                ) : (
                  <Field label="Label shown">{(id) => <input id={id} className="adm-input" value={sender.label} onChange={(e) => setSender({ type: 'unknown', label: e.target.value })} />}</Field>
                )}
                {event.action.type === 'message' ? (
                  <>
                    <Field label="Content">
                      {(id) => (
                        <select
                          id={id}
                          className="adm-input"
                          value={event.action.type === 'message' ? event.action.content.type : 'text'}
                          onChange={(e) => {
                            if (event.action.type !== 'message') return
                            const type = e.target.value as 'text' | 'image' | 'voiceNote'
                            setEvent(index, { ...event, action: { ...event.action, content: type === 'text' ? { type, text: '' } : { type, key: '' } } })
                          }}
                        >
                          <option value="text">Text</option>
                          <option value="image">Image</option>
                          <option value="voiceNote">Voice note</option>
                        </select>
                      )}
                    </Field>
                    <Field label={event.action.content.type === 'text' ? 'Text' : 'Media key'} wide>
                      {(id) => (
                        <input
                          id={id}
                          className={`adm-input${event.action.type === 'message' && event.action.content.type === 'text' ? '' : ' adm-input--mono'}`}
                          value={event.action.type === 'message' ? (event.action.content.type === 'text' ? event.action.content.text : event.action.content.key) : ''}
                          onChange={(e) => {
                            if (event.action.type !== 'message') return
                            const content = event.action.content
                            setEvent(index, { ...event, action: { ...event.action, content: content.type === 'text' ? { type: 'text', text: e.target.value } : { type: content.type, key: e.target.value } } })
                          }}
                        />
                      )}
                    </Field>
                  </>
                ) : (
                  <Field label="Recording key" wide>
                    {(id) => (
                      <input id={id} className="adm-input adm-input--mono" value={event.action.type === 'call' ? event.action.recording : ''} onChange={(e) => event.action.type === 'call' && setEvent(index, { ...event, action: { ...event.action, recording: e.target.value } })} />
                    )}
                  </Field>
                )}
              </div>
              <button type="button" className="adm-btn adm-btn--sm adm-btn--danger adm-self-start" onClick={() => onChange({ ...body, phoneEvents: body.phoneEvents.filter((_, i) => i !== index) })}>
                <Trash2 className="adm-icon" aria-hidden="true" />
                Remove event {index + 1}
              </button>
            </div>
          </details>
        )
      })}
      <button type="button" className="adm-btn adm-btn--sm adm-self-start" onClick={add} disabled={!firstStage}>
        <Plus className="adm-icon" aria-hidden="true" />
        Add phone event
      </button>
    </div>
  )
}
