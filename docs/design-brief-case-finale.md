# Design brief: case finale (solved / unsolved) and the walkthrough

Previous briefs: `docs/design-brief-culprit-selection.md` (the accusation grid and verdict), `docs/plan-accusation-sound-takeover.md`. Theme: `docs/noir-theme.md`.

## 1. Job and audience
- **Surfaces:** the wall Display (`/display/:id`, Experience), then the Lead desk and Detective phones (Operate, reading).
- **Moment:** the last accusation lands. The room has played for an hour; the ending is the payoff. Today the Display ends on a small "Así fue" paragraph (and, after a correct accusation, usually nothing, see 7), the Lead gets a short sheet that points at the TV, and detectives get a stamp.
- **Job:** make the ending feel earned (solved) or heavy (unsolved), then tell the room what really happened, on the wall and in everyone's hand.

## 2. Outcome and proof
- Success: from the couch, within two seconds everyone knows whether they won and who did it; afterwards anyone can read the whole walkthrough, on the TV or on their own phone.
- Product truth: one event (`accusation.succeeded` / `accusation.attemptsExhausted`) ends the case on three kinds of screen at once.

## 3. Direction (inside the noir world, no new tokens)
- **Thesis:** the finale closes the case file. Solved: the scene is released. Unsolved: the lights go out on the investigators and come up on the one who got away. Same object vocabulary as the tape moments (barrier tape, polaroid, string, stamp), no confetti, no trophies.
- **Every "CULPABLE" stamp below was replaced (2026-12-16) by a cell door with a "Culpable" plate, lit as its sound slams: see "Cell door" in `docs/noir-theme.md`.**
- **Replaced (2026-12-16) by a title card made of cuts, see "Case finale (Display)" in `docs/noir-theme.md`.** Solved, Display (about 4 s, persistent end): the culprit's polaroid lifts to centre while the others fall back; red string snaps in from the board's edges to the print; a brass "CULPABLE" stamp thuds down on it with the `solved` cue; the barrier tape on the board's edges is pulled away (the inverse of the accusation moment). Then the walkthrough.
- **Also replaced (2026-12-16) by the same title card, to spare the TV.** Unsolved, Display (about 4 s, persistent end): the third "INOCENTE" stamp lands, the lamp flickers and the board falls dark; a single spotlight comes up on the true culprit's polaroid, muted string-red ring, name; a worn "CULPABLE" stamp in muted ink. Low sting, no fanfare. Then the walkthrough.
- **Walkthrough, Display: "Así fue".** A typed report sheet pinned beside the culprit's polaroid (not a panel). Paragraphs appear one at a time on their own, paced by length (about 4 to 12 s each, typewriter cue), then the full text stays. The newest paragraph is always in view; when it all fits it stops moving. Large reading size for TV, about 60ch measure.
- **Phones (Lead and Detective):** the `VerdictSheet` becomes the finale: a short version of the same moment (stamp + culprit portrait + vibration, about 1.5 s), then the walkthrough as normal scrollable text below, all at once (people read at their own pace). The unsolved sheet now names the culprit instead of pointing at the TV.
- **Implementation consequence:** a finale choreography next to `TapeMoment` (same `useChoreography`, `motion`, `sound`), the walkthrough sheet replacing `acc__walk` in `AccusationView`, `VerdictSheet` extended for both roles, one read of the culprit + walkthrough for every seat.

## 4. Scope and boundaries
- In: the two finale moments, the walkthrough on Display, Lead and Detective, the backend contract change in 7, mocks/fixtures for it.
- Untouched: the three existing tape moments, the accusation grid and wrong-verdict stamp, the abandoned (lamp out) screen, the closed-case panels other than their copy.
- Anti-goals: celebration clichés (confetti, fireworks, scores), a new colour or font, hiding the outcome behind the animation, a walkthrough the Lead has to drive.

## 5. States and ranges
- Walkthrough: 1 to ~8 paragraphs (split on new lines, `paragraphs()`), ~100 to ~1500 characters. Empty walkthrough: the finale plays, no sheet.
- **Replayed / refresh:** no animation, no sound, no auto-reveal: the end state with the full walkthrough is already in place.
- **Culprit read pending:** the outcome stamp plays at once; the culprit/walkthrough fills in when read (finale waits up to `MOMENT_READY_MS`, like the tape moments, then shows what it has).
- **Read fails:** the stamp and outcome stay; the walkthrough area shows the existing retry note. Never blocks.
- **After 15 min** the API answers `401`: keep whatever was already read on screen.
- **Reduced motion:** every end state appears with a short fade; stamps are still images; paragraphs appear without typing.

## 6. Interaction and layout
- Display: no input needed; the remote / arrow keys scroll the sheet if it overflows; the wall stays on the accusation view.
- Wide (laptop/TV): culprit polaroid left, report sheet right. Narrow/portrait: polaroid above, sheet below.
- Phones: full-screen sheet, stamp + portrait at the top, "Así fue" heading, text, a "Cerrar" button to the closed-case screen; the walkthrough stays reachable from that screen.
- `aria-live` announces the outcome and the culprit; the walkthrough is plain readable text, not live-announced paragraph by paragraph.

## 7. Constraints and open decisions
- **Backend gap (decided: fix in the API).** After a correct accusation the final stage's `walkthrough` stays hidden (`solutionRevealed` is false; `Investigation.kt` discloses it only when revealed), and `GET .../culprit` answers only the display seat and only after the attempts run out. Proposed contract: `GET .../culprit` answers every seat role for any `FINISHED` investigation (solved or exhausted). Then Display, Lead and Detective read culprit + walkthrough the same way. To agree in the `mystery` repo before building; the frontend regenerates `schema.d.ts` and drops the `CurrentStage.walkthrough` shim in `client.ts`.
- Preview fixtures currently pre-reveal the last solution (`jumpToLastStage`), which hid this gap; the fixture must follow the new contract.
- Copy (Spanish, `es.ts`): stamp "Culpable" (both endings), header "Caso cerrado" / "Caso sin resolver", "Así fue", "Fue {{name}}". Exact wording to confirm in the mockups.
- Sound: reuse `solved` / `wrong`; one new low cue for the lights going out, same synthesized family.
- Next step: HTML mockups of both finales and the walkthrough at phone, laptop and TV for approval, then build.
