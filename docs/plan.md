# Plan: Detective UI (agreed in /grill-me)

The previous contents of this file (the Display plan) are unchanged in `docs/plan-display.md`. Tone, theme, stack and language carry over: night-desk detective, es-ES with "tú"/"vosotros", plain CSS variables, TanStack Query, react-i18next, no hard-coded user strings. Inputs: `docs/ui-product-definition.md`, `docs/ui-views-and-experience.md`, `docs/design-system.md`, `docs/ui-gaps-and-frontend-plan.md`.

## Scope
The Detective is an anonymous, read-only, phone-first field notebook. One build covers Join, Case, Characters, the accusation outcome, the end and abandoned states, and `?preview` fixtures.

Not in scope: **no in-game phone** (that is a Display feature), no audio or sound engine, no private notes, no board, no culprit or walkthrough (the culprit read is Display-only), no write operations.

## Join (`/join`)
- `/join#code=…` auto-registers; a manual code field is the fallback. The code is a secret: removed from the address bar once read, never logged or stored.
- `registerDetective({inviteCode})`. Every failure shows one generic "can't join with that code" message. `503 DETECTIVE_NAME_GENERATION_EXHAUSTED` retries automatically. `409 INVESTIGATION_FULL` (not implemented in the backend yet) gets its own message.
- On success: store the seat `{investigationId, memberId, role: 'DETECTIVE', name}` and go to `/detective/:investigationId`, with a short "you are Detective X" welcome moment first.
- Revisiting `/join` with a stored detective seat goes straight back in. A refresh never calls `registerDetective` again (it would create a new detective with a new name).

## Layout (`/detective/:investigationId`, lazy route tree)
- Phone: two bottom tabs, **Caso** and **Personajes**, with a ribbon-bookmark mark on the active one.
- Tablet and laptop (768px+): both sections side by side, no nav. TV: root scale and one column, no separate design.
- Header: detective name, connection lamp.

## Case
Stage bar (stage n of total, title), the challenge (the final stage shows the fixed prompt), revealed hints only ("no hints revealed yet", never a total), and the current stage's evidences with an "Earlier stages" toggle. No solution, no board.

## Characters
Portrait gallery with names. A tap opens a larger card (photo and name only): a bottom sheet on phone, a modal on larger screens, closable with swipe, Esc or a button. No notes, no accusation controls.

## Live feedback
- `stage.unlocked`, `stage.hintRevealed`: re-read state; a "new" dot on the Case tab when it is not open; polite screen-reader announcement.
- `accusation.failed`, `accusation.attemptsExhausted`: full-screen "WRONG" stamp with a text label and the accused character's portrait for a few seconds, then it dismisses. `attemptsLeft` is not sent to detectives, so it is not shown.
- `accusation.succeeded`: "CASE CLOSED".
- `investigation.ended`: end screen, stream closed, no culprit or walkthrough.
- `investigation.canceled` or any seat `401`: "this investigation has been abandoned".
- Stream drop: the connection lamp shows reconnecting. Replayed events update state silently.

## Sound
None for the Detective in beta. No sound engine, mute control or unlock gate in this tree.

## Design
Night-desk system plus a paper-notebook feel (ruled lines, ribbon bookmark). Lead skill `impeccable`, final audit `web-design-guidelines`.

## Data
Real API via `seatFetch` and `useInvestigationStream`; `?preview` fixtures (invite code, detective member, a console hook to emit events) so every state can be screenshotted.

## Docs to update
Remove the Detective phone from `ui-views-and-experience.md` (sections 6, 8, 10), `ui-product-definition.md` (6.3 and the views table) and `ui-gaps-and-frontend-plan.md`; record that the Detective has two sections and no sound.

## Done means
- `npm run lint` and `npm run build` pass; Vitest covers seat restore without re-registering, the new-dot logic and replayed-event silence.
- Browser checks at phone, tablet, desktop and TV sizes using `?preview`.
