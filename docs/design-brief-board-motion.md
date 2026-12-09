# Design brief: Display board motion (post-its and notebook)

Status: **confirmed**. Crumple renderer: Canvas 2D. Mockup: `docs/mockups/display/animaciones.html` (serve the repo root, e.g. the `mockups` launch config on :5190; use Slow motion ¼× to inspect).

## Job and audience
The room watches the shared Display while the Lead adds, rewrites and removes notes. Every change has to read at a glance from the sofa, and it has to look like a real object on a real desk. Mode: Experience inside an Operate surface. The motion is the feedback, so it must never hide the result.

## Selected direction (agreed)
- **Post-it, created:** a pad slides in at the lower left of the board and a black marker writes the note on the top sheet. The sheet then peels off (bottom edge first, glue strip last), is carried to its spot as it relaxes in the air (its shadow grows and then tightens), and is stuck down: the strip is pressed flat, and the free edge flutters and settles into a resting curl. **No pin on post-its.** Pins stay on polaroids only.
- **Post-it at rest:** a glue strip that is slightly glossier at the top, a gradient that warms toward the bottom, paper grain, a free bottom edge curled about 4° toward the viewer, and a shadow that falls mostly under the curl.
- **Post-it, removed:** it peels from the bottom-right corner and lifts off the felt (shadow softens), crumples edges-first into a creased, lit ball while tumbling, is tossed in an arc, and drops into a top-down wire wastebasket. The basket rim covers the ball, and the basket gives a small jolt as it lands. The basket grows from 3.2rem to about 5.4rem so the drop reads at TV distance.
- **Notebook text:** graphite pencil with grain, not ink. Post-its stay in marker.
- **Notebook, edited:** an eraser scrubs each line back and forth, snaking from line to line. Letters fade unevenly with each pass, rubber crumbs collect and are brushed off, and a faint smear and ghost of the old words stay behind. A pencil then writes the new text, and the ghost fades over about 5s.
- **Notebook, removed:** the same eraser pass and brush, then the lines below slide up into the gap.
- **Tools only, no hands:** marker, pencil and eraser are seen from above, each with its own shadow. The shadow grows as the tool lifts between words.

## Crumple renderer: Canvas 2D (decided)
A small Canvas 2D overlay on the board draws the note as a textured triangle mesh (17×17 vertices) with per-facet lighting, and only while a removal plays. No new dependency. Measured in the mockup at about 1.7 ms per frame (worst 3.3 ms) at 1280×800.
- The paper simulation (peel, lift, crumple, toss, drop) is pure and lives apart from the drawing, so it can be unit-tested like `noteStage`.
- The note's texture (paper, strip, grain, handwriting) is drawn from the real DOM note at the moment it is removed, so the hand-off doesn't jump.
- Watch for seam hairlines between facets: keep the 0.6px triangle overlap, and check at DPR 1, 2 and on 4K.
- The WebGL/three.js version was rejected: about 202 KB extra for a difference that's small at TV distance, plus WebGL risk on TV browsers. It stays in the mockup only as a reference.

## Scope and boundaries
- Display desk only (`src/display/Desk.tsx`, `Notebook.tsx`, `NoteText.tsx`, `noteStage.ts`, `display.css`). Lead and Detective are untouched.
- The `noteStage` job queue, ordering (removals first) and backlog speed-up stay as they are. Durations change (see below).
- Sound cues keep their visual twins: pen becomes marker or pencil, add an eraser rub, and keep crumple and toss, re-timed.
- Anti-goals: no hands, no cartoon squash-and-stretch, no glow (the current yellow glow goes), and nothing that loops.

## States and ranges
- Note text runs from 1 to about 120 characters. Writing speed is capped so a long note never crawls (the current `typingMs` cap still applies).
- Mockup timings at 1× speed: add about 2.5s plus the writing (currently 2.0s), remove about 2.4s (currently 1.5s), edit about 2s of erasing plus the writing (currently 2.4s). The backlog rule (more than 4 waiting: half time) still applies.
- Reduced motion: everything collapses to a 200ms fade. No tools, no crumble, no flight.
- Reload, reconnect or replay: everything is placed at once, as today.

## Constraints
- TV and laptop only. rem scales with the wall. Check at 1280×800, 1920×1080 and 3840×2160.
- Motion tokens: the existing ease for arrivals. Physical moves (peel, toss, drop) use their own curves, and that's intentional.
- Accessibility: the canvases and tools are `aria-hidden`. The desk still announces each change once, and the text stays in the DOM for assistive technology.
- `docs/noir-theme.md` needs updating when this ships (post-its lose their pin, graphite notebook, bigger basket).
