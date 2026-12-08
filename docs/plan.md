# Plan: noir join/waiting screens, sound toggle, character detail, phone ordering (agreed in /grill-me)

Previous plans: `docs/plan-lead-player-postits.md`, `docs/plan-accusation-sound-takeover.md`, `docs/plan-culprit-selection.md`.

## 1. Noir restyle of joining and waiting screens
- `SoundGate`, Display join page and Display connecting/error status panels follow `docs/noir-theme.md`: `#171717` surface, 1px `#6b6b6b` border, 4px radius, no tilt, shadow only on the gate (a dialog), uppercase League Gothic titles, uppercase mono labels, one yellow primary, "Seguir sin sonido" as a bordered secondary button, flat mono join slots, no flicker on the status icon.
- Detective join and status screens stay on the legacy theme (separate redesign).

## 2. Sound button
- A pure mute/unmute toggle with `aria-pressed`; no panel, sliders or `ambience`. `cues` fixed at 0.8, `voice` at 1; only `muted` persists.
- One press while locked unlocks and unmutes. Muting applies to a recording already playing.

## 3. Character detail
- While open, the notebook and phone are hidden and the detail uses the whole wall. The phone stays mounted and is silenced like during a takeover.
- Notes flow into an auto-fit grid and scroll as a last resort; the polaroid is sized to the viewport height so it fits at 1280x720.

## 4. Phone vs stage unlock
- After `stage.unlocked`, phone events (banner, tone) wait for the investigation refetch, up to 1.5 s (`STAGE_SETTLE_MS`), not for the 10 s controller pause.
- Backend ask: emit `stage.unlocked` before that stage's phone events (the client cannot reorder an earlier phone event).

## 5. Noir reference
- `docs/noir-theme.md` documents tokens, type, shape, components and rules for Lead and Display; linked from `DESIGN.md` and `CLAUDE.md`.

## Verification
lint, build, unit tests with the coverage gate, browser checks of the join page, gate, sound toggle and the character detail at 1280x720.
