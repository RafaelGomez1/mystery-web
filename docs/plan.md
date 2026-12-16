# Plan: `?perf`, a performance readout for the Display

Delivery 1 of `docs/plan-display-tv-performance.md`, agreed on 2026-12-16 through `/grill-me`. Previous plan archived at
`docs/plan-phone-toggle.md`. Deliveries 2 to 4 wait for the "before" numbers of the LG and for approved mockups.

## Decisions
1. `?perf` on any address shows the readout. Like `?keys`, it is read once, so it survives the way from the code screen to the wall.
2. It shows the browser and its version, commit, viewport and pixel ratio; the delay from a key to the screen; and, per named animation, the longest freeze and the frames lost. The worst figures stay until the page is reloaded, to be photographed.
3. Nothing is sent or stored anywhere, and codes are never shown.
4. It must not distort what it measures: frames are only counted while something named is running, and the readout is only redrawn once everything is still. Without `?perf` nothing is measured.
5. It takes no focus and no pointer, so a remote works exactly as without it.
6. Measured: changing portrait, other keys, ticket print, ticket flight, post-its, notebook, phone, stage unlock, solution, accusation, finale.
7. No animation changes here: these are the "before" numbers.
8. Done: lint, build, coverage gate, an `e2e/tv-remote.spec.ts` case, checked in a browser.
