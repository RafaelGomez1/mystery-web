# Plan: Lead as player, accusation-phase desk, grouped join code, post-it fit (agreed in /grill-me)

Previous plans: `docs/plan-accusation-sound-takeover.md`, `docs/plan-culprit-selection.md`.

## 1. Lead hints (the Lead is also a player)
- An unrevealed hint shows only a numbered black seal, "Pista N · Sin revelar". Its text is not in the DOM or readable by screen readers. Revealed hints and the revealed solution stay readable.
- Backend ask (not in this repo): `GET /v1/api/investigations/{investigationId}` should omit `text` of unrevealed hints for the `LEAD` role (and `DISPLAY`), keeping `id`, `number`, `revealed`.

## 2. Investigation tab once the accusation has started
- Hidden: next-step panel, hint/solution ladder with seals, skip buttons.
- Kept: stage question and step progress, the accusation panel, and a collapsed read-only "Lo revelado" list (revealed hints + revealed solution).
- Before the accusation starts the tab is unchanged.

## 3. Display join code
- Eight slots in two groups of four with a gap, filling as typed or on the keypad. One real hidden numeric input underneath, so paste, `#code=`, keypad and auto-submit at 8 digits behave as before.

## 4. Post-its
- Display post-its: the type is fitted by measuring in the browser (box size unchanged), shrinking until no word is wider than a line, floor 12px (0.75rem). Past the floor a word may break only if longer than a whole line; if the text is still too tall it is clamped with an ellipsis (the focused view holds the full text). Re-fits on width change.
- Word breaking `anywhere` becomes `break-word` + `text-wrap: pretty` on the focused note, notebook, Lead board notes and detective notes (CSS only).

## Verification
lint, build, unit tests with the coverage gate, browser check of the join code, Display board and Lead hints.
