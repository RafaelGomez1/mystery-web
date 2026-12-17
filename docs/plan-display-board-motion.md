# Plan: Display board motion (post-its and notebook)

Agreed on 2026-12-09 through `/impeccable shape`: the brief is `docs/design-brief-board-motion.md` and the approved mockup is `docs/mockups/display/animaciones.html`. Previous plan archived at `docs/plan-detective-desk-shell.md`.

> Since 2026-12-17 the drawing is lighter, for TVs: no canvas, crumbs or letter-by-letter writing. `docs/noir-theme.md`
> ("Board motion") describes how it works now; `docs/plan-display-tv-performance.md` says why.

## Decisions
1. Post-it created: a pad slides in, a marker writes on it, the sheet peels off (bottom edge first) and is carried to its place and stuck down by its glue strip, then the free edge settles into a curl. No pin on post-its.
2. Post-it at rest: glue strip, warm gradient, paper grain, a bottom edge curled about 4°, and a shadow mostly under the curl.
3. Post-it removed: it peels from a corner, lifts, crumples into a lit ball, is tossed in an arc and drops into a two-layer wire wastebasket (about 4.6rem). Drawn on a Canvas 2D mesh, no dependency.
4. Post-it edited (not in the brief, kept small): the marker scribbles over the old words, then writes the new ones. No glow, no pin.
5. Notebook in graphite pencil. Edit: an eraser rubs the paragraph out (crumbs brushed off, a faint ghost stays), then the pencil writes. Remove: the eraser rubs it out, then the lines below slide up. Add: the pencil writes it.
6. Tools are shown without hands, each with its own shadow.
7. Timings follow the text: the writing time scales with length, and so does the rubbing time (old text). The rest is fixed and halves when more than 4 changes are waiting. Reduced motion is a 350ms fade.
8. Sound: pen while writing, a new `rub` cue while erasing, `paper` when a post-it is stuck, crumple and toss when it is thrown.
9. Out of scope: Lead, Detective, focus view, API.
