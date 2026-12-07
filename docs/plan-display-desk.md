# Plan: Display redesign, "the desk" (agreed in /grill-me)

The previous Detective plan is kept in `docs/plan-detective.md`; the earlier Display plan is `docs/plan-display.md`. Stack, language and data layer carry over: React 19 + TS + Vite, plain global CSS with variables, TanStack Query, react-i18next (es-ES, "tú"), no hard-coded user strings, SSE via `useInvestigationStream`.

## Goal
Rebuild the whole Display view as one top-down desk. The board and the phone must be excellent. Replace the grid-of-columns board (reads like a matrix) with a chaotic investigation board.

## Composition and look (noir, same system as the Lead)
- Landscape-first desk. Cork-style board fills ~70–75% of the width. Notebook lies on the desk beside/below it, phone on the right, nothing overlaps board content. Small wastebasket in a desk corner. No other props.
- Noir tokens from the Lead: desk `#0f0f0f` with soft top-left lamp glow, charcoal desaturated felt/cork board with faint grain, grayscale polaroid frames (portraits untinted), notebook paper `#d4d4d4`, near-black phone. Only colour: yellow post-its, brass pins (`#e8c547`), red alarms. League Gothic (labels, question strip), JetBrains Mono (metadata). Caveat only for handwritten post-it and notebook text (relax the DESIGN.md rule for notes only). Flat surfaces, shadows only on lifted objects.
- Display moves onto the Lead token set; tokens are reusable by Detective later. Detective and other screens are out of scope (follow-up); legacy tokens stay until then.
- Slim question strip across the top, always visible: challenge text wraps and shrinks to max two lines, never truncates; `culpritSelection` shows the fixed prompt. Stage number and hints as small chips; sound control, connection lamp, detectives badge, view switch in a small cluster on the right.
- Keep: Pruebas (evidence) view and Tablero/Pruebas switch, takeovers, `1`/`2` keys, d-pad support, sound gate, replaced/terminal panels. Restyle only.
- Portrait/narrow fallback: phone becomes a compact floating button that expands over the board; board and notebook stack. Must work and be screenshotted, not polished as hard as landscape.

## Board
- Every case character gets a polaroid + pin, including those without notes. No strings.
- Placement deterministic from the character id (stable slot, seeded tilt/offset). Each note = one post-it beside its character. Notebook has a reserved zone.
- No paging. Shrink to a readable floor (~24px text at 1080p), then post-its overlap with newest on top.
- Optional focus-zoom on one character (arrows + OK, Esc to leave) enlarging photo and post-its over a dimmed desk. The old changed-column pulse becomes the glow after create/edit.
- General notes: open notebook on lined pages, one paragraph per note, Caveat. Automatic page flip to the page holding the latest change, page indicator, older pages reachable by click/d-pad.

## Note animations (live, non-replayed SSE only)
- `board.noteAdded`: blank post-it drops next to the character, text writes itself in with pen-scratch sound, pin pushes in.
- `board.noteEdited`: post-it lifts, old text scratched out, new text writes in, re-pinned, brief glow.
- `board.noteRemoved`: unpinned, crumpled into a ball, arcs into the wastebasket; others stay put.
- Notebook: new/edited paragraphs write in; removed paragraph scribbled out, those below slide up.
- Bursts are queued (each ~1.5–2.5 s), queue speeds up when more than 4 wait.
- Initial load, reconnect and replay place everything instantly; desk fades in once (260 ms). `prefers-reduced-motion`: fades only, no throw/crumple. Sound follows mute setting.
- Animation logic lives in pure, unit-tested functions (diff of board state + event → animation jobs), in `displayModel.ts` or a sibling.

## Phone
- Generic modern smartphone seen from above: dark metal frame, rounded screen, punch-hole, status bar (real clock, static signal/battery), home indicator, screen glow. No brand marks or copied OS UI. Portrait body, tilted a few degrees, fixed aspect ratio. Always visible; idle on lock screen.
- Lock screen, home screen with two apps (Calls, Messages) plus inert slots. On event: wake, notification banner + app badge, auto-open the relevant app after ~2 s; calls jump to the incoming call screen. Back to home after 30 s idle. Usable by mouse, touch and d-pad (`P` focuses phone, arrows move, OK selects).
- Messages: threads grouped by sender, unread dots, known senders use the character photo, unknown use label + generic avatar. Bubbles: text, playable voice note (`audioUrl`), image placeholder (backend gives only a key).
- Calls: recents list (answered/missed, time). Incoming call rings ~20 s, answered with OK/click, recording plays in an in-call screen with progress bar. Unanswered becomes missed; recording stays playable from Calls.
- Call state in `sessionStorage` per investigation; replayed calls show as "recording available", not missed. A second call while one rings/plays queues; the earlier one is marked missed after timeout. Takeover during a ring mutes the ring and covers the desk; call stays pending within its 20 s window. Messages during a call: banner only.
- Vibration: visual shake plus `navigator.vibrate` where supported.

## Sound
All cues synthesized with Web Audio (ringtone, message tone, pen scratch, pin, paper, crumple, toss); no asset files. `sound.ts` may prefer a file if present later. Existing settings store, mute/volume and SoundGate kept.

## Delivery and verification
Five slices on this branch, each passing `npm run lint`, `npm run build` and the coverage gate (90% lines/statements, 85% branches): (1) question strip + desk shell + tokens + sound engine; (2) board + notebook + layout; (3) note animations; (4) phone shell, apps, call flow, ringtone, vibration; (5) responsive fallback, e2e specs, screenshots, DESIGN.md/PRODUCT.md updates. Then impeccable critique/audit/harden/polish, web-design-guidelines, multi-device screenshots. Verified in `?preview` with the fake SSE bus.

## Follow-ups, not workarounds
Backend: message image URLs; no call-state API. Product: Detective and remaining screens onto the noir system. `docs/ui-views-and-experience.md:297` lists a Lead phone tab that contradicts PRODUCT.md.
