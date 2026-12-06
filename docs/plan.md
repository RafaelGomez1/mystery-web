# Plan: Display UI (agreed in /grill-me)

Tone, theme, stack and language are unchanged from `docs/plan.md` (night-desk detective, es-ES with "tú"/"vosotros", plain CSS variables, TanStack Query, react-i18next, no hard-coded user strings). Inputs: `docs/ui-product-definition.md`, `docs/ui-views-and-experience.md`, `docs/design-system.md`, `docs/ui-gaps-and-frontend-plan.md`.

## Scope
Display is the shared, anonymous, read-only wall. Built in slices; **this build = slices 1 and 2 plus the phone dock without audio**.

1. Join and shell: `/display/join`, sound unlock, stage bar, connection lamp, mute, members badge, view nav, terminal states (finished, abandoned, "this display was replaced").
2. Board: characters with notes, general notes, density handling, character focus.
3. (Later) Evidences view, hint and solution takeovers.
4. (Later) Phone audio playback and grow-on-incoming interrupt.
5. (Later) Accusation and end animations (wrong stamp, case closed, lamp out).

In this build the phone dock shows the real feed (text messages and call entries, newest highlighted, buzz and ring in place) with no audio and no grow-on-incoming interrupt.

## Target and device rules
- Primary target: a laptop on HDMI or a casted tab. Pointer and keyboard are primary; every control is also focusable and d-pad reachable with a visible focus ring.
- 1080p: 28px body (root 175% at 1800px+, 350% at 3000px+), 5% safe margin, no scrolling in the main view, no pure white fills.
- Other viewports still work (phone, tablet, laptop, TV) per `ui-views-and-experience.md` section 4.

## Layout
- **Stage bar:** large top band (stage n of total, title, challenge; the final stage shows a fixed in-world prompt). Connection lamp, mute and the "detectives in: n" badge (Lead plus detectives, Display not counted) sit at its right.
- **Main area:** two views, **Board** (default) and **Evidences** (current stage, "Earlier stages" toggle; the view itself is built in a later slice). Switched by controller (d-pad left/right and OK), keyboard (arrows, `1`/`2`), click or touch via a bold nav. Returns to Board after 60 s idle; the timer pauses while an evidence is open.
- **Phone dock:** permanent right column (~28% width) on TV and laptop; narrower and collapsible on tablet; a bottom tab on phone-size viewports. History scrolls inside the dock only.

## Board
- One view. Each character is a column: pinned photo (slightly rotated) with the name label, and that character's notes stacked underneath as post-its. No separate Characters section.
- Characters in a fixed order (the characters read), so columns never reshuffle when notes arrive. Characters without notes show only the photo. Names come from the board read, portraits from the characters read, merged by `characterId`.
- General notes: one larger sheet pinned in a fixed prominent spot, not a column.
- String: decorative short string from each pin to its photo, drawn when a note arrives (no relationship data exists in the API).
- Density: scale type and sizes to fit; never below the readable size. If it cannot fit, page through groups of characters on a timer, and jump to a character whose notes just changed. Note positions are stable per note id.
- Manual focus: the controller selects a character (d-pad or pointer) to open a large view with the photo and every note at full size; Back returns.

## Events and view switching
- A new stage or evidence switches to Evidences for about 6 s. A new hint, the solution, a wrong accusation and case closed take over the main area for about 6 s, then return to the previous view. Board note events stay on the Board and highlight the changed character's column.
- No switch on `replayed: true` events, nor within 10 s of the last controller input. Replayed events update state silently with no animation or sound.
- Events only invalidate queries; REST reads stay the source of truth. Stream closes on `investigation.ended` and `investigation.canceled` with no reconnect.

## Sound
- Engine only, no assets yet: full-screen "turn the sound on" unlock at the end of the join step (any key, remote button or tap), master mute, three volume layers (ambience, cues, voice) remembered per device.
- Cues are silent when a file is missing. Ambience is off by default. Every cue has a visual twin.

## Data and routes
- Real API via the shared `seatClient` and `useInvestigationStream`, plus a `?preview` fixture mode (extending `src/preview/fixtures.ts`) that simulates the event stream so every state can be screenshotted.
- Routes: `/display/join` (8-digit code typed with a TV-friendly pad, or `#code=` from the Lead's link) and `/display/:investigationId`. Lazy-loaded route tree; reuse `StageBar`, `ConnectionLamp`, `Board`, `PhoneFeed`, `StatusPanel`, `HintsIndicator` and `EvidenceGallery`, adding Display variants only where TV scale or behaviour needs them.
- `401` on a seat call shows "this investigation has been abandoned"; a replaced display (stream lost within ~5 s) shows its own message.

## Docs to update
`docs/ui-views-and-experience.md`: section 7.2 (Evidences is a switchable view, not an interrupt), 7.4 (phone is a permanent dock), section 8 table (Display row), and the Board in 7.1 (notes under each character photo).

## Done means
- `npm run lint` and `npm run build` pass.
- Vitest covers view switching, idle return, event-driven takeover and its suppression (replayed, recent input), and character ordering/merge.
- Browser checks at phone, tablet, laptop and TV sizes (1080p and 4K) using `?preview`.
