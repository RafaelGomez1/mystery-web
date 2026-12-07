# Design brief: culprit selection (Lead and Display)

Source of truth: `docs/plan.md` (agreed in /grill-me). Previous briefs: `docs/design-brief-icon-first-actions.md`, `docs/design-brief-display-desk.md`.

## 1. Job and audience
- **Surfaces:** wall Display (`/display/:id`, Experience mode with Operate controls), Lead desk (`/lead`, Operate), Detective phones (outcome only, legacy look).
- **Moment:** the last stage ("¿Quién fue?"). The room has gathered evidence for an hour and now has to commit to one name, up to three times. The Display must make that choice feel like a verdict, the Lead must make it deliberately.
- **Job:** the Lead decides when the room is ready (Start), the room reads the grid from across the room, the Lead picks and confirms, everyone sees the verdict at the same moment.

## 2. Outcome and proof
- Primary action: accuse one character. Success: a wrong guess is understood in under two seconds from the couch (who, "Inocente", attempts left); a right guess is unmistakable on every device.
- Truth only this product has: three screens, one event stream. The verdict lands on the wall, the Lead's tablet and every phone from the same event.

## 3. Direction (inside the established noir "Evidence Board" world)
- **No new world.** Same tokens (`desk`, `paper`, `brass`, `string`, `ok`), same Special Elite display face, same stamp device (`stamp`, `dstamp`). No new colour, radius or shadow.
- **Thesis:** the suspects become a row of polaroids pinned under the lamp; a verdict is a rubber stamp, not a modal. The grid never leaves the screen: wrong portraits go to greyscale under an "INOCENTE" stamp, so the board itself records the case.
- **Focal moment (Display, solved):** the culprit's polaroid lifts to centre, the rest fall to 25% and shrink, a brass spotlight ring, "CASO RESUELTO" stamp, walkthrough beneath. Persistent.
- **Exhausted:** same grid, everyone dimmed, the true culprit lit with a muted string-red ring and the walkthrough. No celebration, no fanfare.
- **Motion budget:** one stamp-in (existing `stamp-in` keyframes, rotate and scale), one grey-out transition, one lift. Under `prefers-reduced-motion` every end state is already in place with a 300ms fade; state is carried by greyscale + stamp text + `aria-label`, never by motion alone.
- **Implementation consequence:** one shared `AccusationGrid` (Display mirror and Lead input) plus thin `AccusationView` (Display) and `AccusePanel` (Lead) wrappers; one `AttemptPips`; one `VerdictSheet` for Lead and Detective phones.

## 4. Scope and boundaries
- **Build:** Display `accusation` view and nav tab; Lead Start button and portrait grid; verdict animation and sound; phones' solved/culprit sheets with vibration; client + mocks for `startAccusation`, `findCulprit`, `accusedCharacters`, `isLastStage`.
- **Untouched:** board, evidences, phone dock, stage loop, other copy, detective layout, header chips, route table.
- **Anti-goals:** no confetti, no particle systems, no full-screen takeover for a wrong guess, no attempt count for detectives, no accusation controls on the Display.

## 5. States and ranges
- **Characters:** 4 in the sample, plausibly 5 to 10 in real cases. Grid is auto-fit; at 10 on the wall, cards stay readable from 3 m (name at least 1.25rem on the wall root).
- **Phase:** not started (Lead: explanation + one brass primary "Iniciar acusación"; Display: unchanged) -> started (grids, pips) -> wrong x1 or x2 (greyed portraits, fewer pips) -> solved or exhausted (end state, persistent).
- **Loading/error:** characters loading = skeleton polaroids; characters error = existing retry notice; culprit read failing on exhausted = grid dims, culprit unnamed, retry link, never blocks.
- **Reload mid-game:** state comes from `accusedCharacters` (Lead and Display); detectives rebuild markers from live events only. Replayed events never animate.
- **Scope missing:** Start and Acusar disabled with the reason in `title`/`reason` text, as today.
- **Multi-wrong in quick succession:** each stamp animates once; the pip loss and stamp are the only motion.

## 6. Interaction and layout
- **Display:** third nav tab (key `3`, icon + label on the active tab like the others) visible only once started; default and idle-return target. The band keeps the stage question. Panel: pips row top-right, grid centred with a max width, 3840 scales with the wall root. Focus ring and d-pad order unchanged.
- **Display transitions:** `accusation.started`, `.failed`, `.succeeded`, `.attemptsExhausted` all pull the wall onto the accusation view immediately (no input hold-back); it stays until someone switches. Switching away to board or evidences is one tap; the view returns by idle timer.
- **Lead:** before start, the cierre section holds the explanation and the brass primary. After start the same section holds the grid as a radiogroup of polaroids (tap = select, 44px+ targets, 8px apart), pips, "Acusar a ..." brass primary, existing confirm dialog. Wrong portraits are `aria-disabled`, greyscale and stamped. After the verdict, a `VerdictSheet` (solved: portrait, name, vibration; exhausted: true culprit) then the existing closed-case panel with corrected copy.
- **Detective:** unchanged layout; `OutcomeSheet` stays for wrong; solved gets the shared `VerdictSheet`; characters tab marks wrongly accused characters (live events only).
- **Sound (Display only):** two new synthesized cues, `wrong` (low dull thud and short falling tone, stamp family) and `solved` (a short ascending brass-like arpeggio, under 2 s). The old shared `stamp` cue for accusations is replaced. Mute and volume sliders apply; replayed events are silent.

## 7. Constraints and open decisions
- Spanish only, copy in `src/i18n/es.ts` ("Inocente", "Caso resuelto", "Iniciar acusación", attempt phrasing).
- 44px targets and 8px gaps on Lead and phones, 3rem+ on the wall; nothing under 13px; body 16px; 3px focus ring; reduced motion honoured; contrast per DESIGN.md.
- Lead has no sound by design; phones vibrate via `navigator.vibrate` where available and ignore it silently otherwise.
- `npm run lint`, `npm run build`, coverage gate (90% lines/statements, 85% branches) stay green; tests find controls by role and name.
- Not invented here: backend names beyond `docs/plan.md`; a suspect flag; any detective-visible attempt data.
