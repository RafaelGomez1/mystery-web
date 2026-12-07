# Plan: culprit selection on the Lead and the Display (agreed in /grill-me)

Previous plans are kept in `docs/plan-icon-first-actions.md` (icon-first actions), `docs/plan-evidence-lead-fixes.md` and `docs/plan-display-desk.md`.

## Goal
Make the final stage ("¿Quién fue?") a real moment: a portrait grid on the Display, an explicit start by the Lead, an animated verdict for every accusation, and a "case solved" moment on every device.

## Flow
1. **Last stage, before the phase.** `currentStage.isLastStage` gates a "Iniciar acusación" button on the Lead. Until the phase starts the Lead sees no portraits and no accuse action. The Display looks as today.
2. **Start.** The button calls `POST /v1/api/investigations/{id}/accusation/start` (204, lead only, idempotent, 409 `STAGE_NOT_FINAL`). The Lead flips on the mutation result and a refetch of `accusationStartedAt`. The Display receives `accusation.started` (`DISPLAY_ONLY`) and auto-switches to a third nav view, `accusation`. The phase is one-way. On a started investigation `accusation` is the Display's default view and its idle-return target.
3. **Accuse.** The Lead picks from a portrait grid (every character, no suspect flag), presses Acusar, and confirms in the dialog. The Lead's UI is the only gate: the backend does not block `solve` before the start. The Display only mirrors. Both grids show 3 attempt pips (Lead and Display only, never detectives).
4. **Wrong (`accusation.failed`).** The Display auto-switches to the accusation view with no input hold-back. The accused portrait greys out and an "Inocente" stamp animates onto it, a pip is lost, a synthesized "wrong" cue plays, and the full-screen takeover is skipped. The Display stays there until someone switches; board and evidences stay one tap away. The Lead's grid shows the same grey-out and pip loss, driven by `accusedCharacters` and the event (the refetch-diff is removed). Detectives keep their stamp sheet.
5. **Solved (`accusation.succeeded`).** Display: other portraits fade, the culprit is spotlit with a "Caso resuelto" stamp, a synthesized fanfare plays, the stage walkthrough appears. It is a persistent end state and replaces the old board end stamp. Lead and detective phones get a dismissible full-screen sheet with the culprit's portrait and name plus a vibration, then the closed-case screen. The Lead's closed-case copy is corrected to match what the Display shows.
6. **Exhausted (`accusation.attemptsExhausted`).** The Display dims the grid, highlights the true culprit from `GET .../culprit` (wired in for the first time), and shows the walkthrough with no celebration. The Lead gets a sheet that says the attempts are spent and points to the room screen: `GET .../culprit` answers only the display seat, so the Lead cannot name the culprit (deviation found while building).
7. **Detectives.** They never receive `accusation.started`, so there is no start banner. Wrong-character markers come from live `accusation.failed` events (best-effort until the backend exposes `accusedCharacters` to them). No attempt counts.

## Contract (new spec: `~/Documents/Mistery Game/mystery-api.json`)
- `InvestigationStateResponse`: `accusationStartedAt`, `accusedCharacters` (ordered, wrong accusations only; absent for detectives; only covers accusations since the field was introduced).
- `CurrentStageResponse.isLastStage` (all roles) replaces client-side `number >= totalStages` checks.
- Event `accusation.started`; `accusation.failed` carries `characterId` and `attemptsLeft` (absent for detectives).
- Sync: diff the spec against `api/openapi.yaml`; only if the differences are limited to this feature, convert to `api/openapi.yaml`, regenerate `src/api/schema.d.ts`, update client and preview/MSW mocks. Otherwise stop and ask.
- Backend suggestions to pass on (not blocking): expose `accusedCharacters` and `accusationStartedAt` to detectives; `ACCUSATION_NOT_STARTED` guard on `solve`.

## Cross-cutting
- Sound: Display only, new synthesized cues in `src/display/sound.ts`, respects mute. Phones: vibration, no audio.
- Motion: every state readable with animations off; reduced-motion fallbacks in CSS; replayed events never animate.
- Copy: Spanish only, in `src/i18n/es.ts`.
- Tone and system: noir editorial "Evidence Board" (DESIGN.md); no new colour, radius or shadow tokens unless the brief justifies them.

## Constraints
44px tap targets 8px apart, no text under 13px (DESIGN.md), body 16px, tests find buttons by role and name, coverage gate stays 90% lines/statements and 85% branches, `docs/screenshots/` regenerated at the end.

## Delivery
Build on `redesign/lead-noir-editorial`. Stage and commit only this feature's files if asked; existing uncommitted work stays untouched. Backend work is out of this repo.
