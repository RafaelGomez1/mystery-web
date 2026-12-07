# Plan: accusation hardening, sound gate, takeover race (agreed in /grill-me)

The previous plan (culprit selection) is kept in `docs/plan-culprit-selection.md`.

## Goal
Three fixes on top of the accusation flow: no duplicate accusation on the Lead, a sound gate that fits the board and never dead-ends, and a hint/solution takeover that never shows an empty sheet.

## 1. Duplicate accusation (Lead)
The grid already greys out and disables accused characters from `accusedCharacters`. The gap is the moment between the accuse call and the refetch, and a stale `picked`. The backend will also reject duplicates.
- `AccusePanel`: remember characters already submitted until the state lists them, lock them in the grid, never let the accuse button or `mutate` act on an accused or submitted id, drop a stale `picked`.
- Preview mock `solve()` rejects a character already accused.

## 2. Sound (Display)
The gate stays (browsers need a first gesture). Sound is not on by default.
- `SoundControl`: pressing the speaker (or un-muting) unlocks audio, so "Seguir sin sonido" is no longer a dead end. While locked the icon shows a distinct "sound off, press to enable" state.
- `SoundGate` restyled to the takeover language: aged-paper sheet, slight tilt, lift shadow, typewriter heading, one brass primary button, "Seguir sin sonido" as a quiet text link, no 48px icon. Focus and keyboard behaviour unchanged.

## 3. Blank takeover (Display)
The SSE event opens the takeover before the refetch brings the text. The event payload carries ids only (`stage`, `hint`, `hintNumber`), never text.
- The takeover shows nothing until the text for that event is in the state (hint with the announced `hintNumber`, or `stage.solution`), up to about 1.5 s.
- After the timeout it is skipped and logged (no placeholder).
- The duration and timer bar are computed from the final text only, so they never restart.

## Verification
lint, build, unit tests with coverage gate, screenshots for the Display gate, takeover and Lead accusation screens.
