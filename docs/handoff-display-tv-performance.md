# Handoff: Display performance on TVs, delivery 3

Written 2026-12-17. Start here, then read `docs/plan-display-tv-performance.md`: it holds the agreed decisions, the
targets and every measurement. This file holds what is not there: where things stand, what to do next, and what was
learned on the way.

## Where things stand

| Delivery | State |
|---|---|
| 1. `?perf` readout | Live |
| 2. Ticket, flat board, earlier loading | Live (`58cb34c`), measured on the LG. The ticket passes |
| 2b. Portrait ring on its own layer (`FocusRing`) | Merged into `main` (pull request 24, `8d92669`). Deployed. **Not measured on the LG** |
| 3. Notes, accusation and the other moments | Accusation: brief agreed and approved (`docs/mockups/display/acusacion-ligera/`), live (pull request 25) and measured on the LG: 967 to 150 ms. Post-its and notebook: mockup built (`docs/mockups/display/notas-ligeras/`), not approved or measured yet |
| 4. TVs from 2022 | Not started |

Delivery 2b passed lint, build and 980 unit tests. `npm run test:e2e` has not been run on it.

## Next work, in order

1. Measure about 15 portrait moves on the LG with `?perf`, for the ring of delivery 2b: the run of `636e082` had none.
2. New stage (233 ms): the accusation's fix is built on `display-light-new-stage`. Measure it on the LG.
3. Post-its and notebook: try `docs/mockups/display/notas-ligeras/` on the LG, choose the ball or the flat sheet, then build it.

The target on the LG: no freeze over 100 ms. Latest figures, worst first:

| Animation | Freeze (ms) | Frames lost | Runs |
|---|---|---|---|
| Post-it: throw away | 467 | 87% | not noted |
| Finale | 367 | 10% | 1 |
| Post-it: edit | 300 | 64% | not noted |
| Notebook: edit | 250 | 66% | not noted |
| New stage | 233 | 33% | 2 |
| Notebook: delete | 200 | 63% | not noted |
| Post-it: write | 183 | 55% | not noted |
| Portrait change, before 2b | 133 typical, 183 worst | 82% | 15 |
| Accusation | 150 | 22% | 1 |
| Phone | 133 (50 typical) | 51% | 12 |
| Ticket: print | 133 (74 the time before) | 14% | 1 |
| Notebook: write | 117 | 53% | not noted |
| Solution (meets it) | 100 | 35% | 2 |

Few runs each, so this ranks them but does not prove small differences. The phone and the ticket
passed the time before (83 and 74 ms): measure them again before touching them.

## Already agreed, do not ask again

- Notes: pen and eraser sweep whole lines; words appear or fade line by line. Flat tool shadow, no crumbs. The sounds
  still match the movement.
- Post-its lose the real 3D tilt and keep a drawn curl and shadow. Needs a before/after mockup.
- The post-it crumple is simplified.
- Every TV gets the same lighter version: no device detection.
- Every visible change is approved as an HTML mockup first (phone, laptop, TV), and animated ones are tried on the LG.

- Accusation: the same six strips, angles, 150 ms beat and sounds. Fewer strips, or the wide strip alone, were ruled out.

**Still open:** how a post-it is thrown away, the paper ball or the flat sheet. Both are in the mockup.

## Where to look

Everything here comes from reading the code. Nothing has been measured on its own, so let the mockup prove each cause
separately, as "Medir" did for delivery 2: the flat board turned out to help portraits and not the ticket.

**Accusation** (`AccusationMoment` in `src/display/TapeMoment.tsx`, span `accusation`)
- The suspects board is mounted behind the moment as it starts (`AccusationView`, `AccusationGrid`), and it starts
  loading the cell door's images too (`loadCell`). Candidate: mount it earlier, or once the dim layer is opaque.
- Each suspect card keeps `.polaroid`'s two `drop-shadow` filters and the tack's blurred ellipses (`polaroid.css`). The
  cork board and the finale replace them with box shadows (`.dk-polaroid` in `display.css`, `.finale-print`).
- `.acc` still has the inset 4rem blur shadow that the cork board lost (`accusation.css`).
- `.tape` has a `drop-shadow` filter (`components.css`). Seven tapes wider than the screen move with it. New stage and
  solution use the same tape, so a lighter one may help all three.

**Post-its and notebook** (`noteMotion.ts`, `motion.ts`, `Ink.tsx`, `Notebook.tsx`)
- `handwrite` runs one `clip-path` animation per letter, and reads the letter's position on every frame to move the pen.
- `rubOut` changes the opacity of single letters on every frame and adds up to 46 crumbs and blurred smears.
- `place` sets `--lift` on every frame, which redraws the tool's `drop-shadow` filter.
- A post-it being stuck down animates `--curl`, which redraws a 3D-tilted sheet with gradients, shadows and SVG grain.
- Throwing one away (`throwPostIt`, `paper.ts`, `paperCanvas.ts`) draws a mesh on a canvas the size of the board, at the
  screen's density (2 at most), from pictures of the note painted just before it starts.

**New stage, solution, finale:** the halves of a torn tape move with a `clip-path` and a filter; the new stage's text is
uncovered with `clip-path`; the finale builds the end board behind the black screen (`onSwap`).

**A key that took 705 ms:** unknown which one. `?perf` could show the name of the worst key.

## What works on the LG

- Draw the finished thing once on a layer of its own, then move it with a single `transform` or `opacity` animation
  worked out beforehand (`feedLines` in `teletypeMotion.ts`).
- Keep what moves off the layer that holds the portraits and post-its (`FocusRing.tsx`).
- Ready-made pictures instead of gradients and blurs (`src/styles/felt/`, drawn by `scripts/felt.py`).
- Start an animation only once loading is over (`calm` in `motion.ts`, `wallQueries.ts`).
- A fast key figure does not mean a fast screen: portraits answered in 15 ms and then froze for 133 ms.

## The accusation mockup

`docs/mockups/display/acusacion-ligera/`. `build.mjs` bundles the app's own React components into `app/`, so "Hoy" is
the real code. Do not run it again once the app changes: it would replace the "before".

- "Ligero" is three switches: lighter tape (`data-cinta`), lighter suspects' board (`data-tablero`), and the board changed
  once "¿Quién fue?" has landed behind a fully opaque dark (`data-cambio`). The first two are only CSS (`ligero.css`).
- In the app, tie the change of board to the strip having landed on screen, not to a timer: with a fixed time it
  happened before the dark was complete when frames came late.
- "Medir" reloads the page for each run, because a game sees this moment once and cold: 1 warm-up and 3 runs of 5
  versions, about 2 minutes. "Entran", "Quieta" and "Salen" split the worst freeze by part of the moment.
- A first version was measured (figures in the plan): 136 ms, 116 without the shake. The second is `src/LightAccusation.jsx`
  plus `goUp` in `src/main.jsx` (the board in steps); its light look is still `ligero.css`.
- The page must be on screen: a hidden browser tab draws no frames and the figures mean nothing.

## The notes mockup

`docs/mockups/display/notas-ligeras/`, post-its and notebook together. `build.mjs` bundles the app's own desk and swaps
only `noteMotion` and `Ink`; both hand over to the app's code while "Hoy" is on. Same warning about running it again.

- `src/noteMotion.js` is the light version. It measures once, before anything moves, then only slides, turns, grows or
  fades layers. Moves are in px: from what is known of Chrome, a move in % of the box's own size is drawn on the main
  thread (not checked on the LG).
- A line of words appears through a window that slides one way while the words inside slide the other way.
- `dibujos.mjs` draws the ball's six steps from `src/display/paper.ts`, and the paper grain.
- "Medir" plays the six actions, today and light: 2 warm-ups and 3 runs each, about 3 minutes. "Piezas" puts one part of
  the light version back as it is today (letters, tool shadow, paper) to see what each is worth.

## The next mockups

Use `docs/mockups/display/ligero/` as the model, in a new folder. It compares "Hoy" (the app's own code and CSS, copied
by `build.mjs` into `real/`) with "Ligero", and its "Medir" button shows a table to photograph. Keep both. Leave the old
folder as it is: running its `build.mjs` again would replace the "before" it was measured against.

- Needs fixed sample notes and suspects, invented, with portraits as real bitmaps.
- Check it at 375x812, 1536x856 (what the LG reports, at 1.25x) and 1920x1080.
- Set text sizes from known widths. Measuring the page once gave wrong sizes on the LG and made the names look bad.
- It is silent, so it does not show what sound costs.

To open it on the TV, the user runs this on the Mac and opens the Mac's network address, port 5191, in the TV's browser:

```bash
python3 -m http.server 5191 --directory docs/mockups/display/<new-folder>
```

## Building it in the app

- Read `docs/noir-theme.md` and `docs/tv-remote.md` first. Update the noir doc where behaviour changes: "Display
  objects", "Tape moments" and "Board effects".
- The tape is shared with the Detective's strip (`.dstrip` in `detective.css`), `.polaroid` with the board, the focused
  character and the accusation grid, and the grid itself with the Lead. Check them all.
- Sounds are scheduled from the same numbers as the movement (`cues` in `noteMotion.ts`). Change both together.
- Reduced motion must keep working. The e2e tests run with it on, so a test about an animation has to turn it off.
- Done means: lint, build, `npm run test:coverage`, `react-review` with no open P0 to P2, checked with remote keys only,
  and measured on the LG at `https://app.kulprits.com/display/join?perf`.

## Working in Claude's sandbox

- Chromium cannot start, so the user runs `npm run test:e2e` and `npm run screenshots`. The saved screenshots still
  show the board from before delivery 2 unless they have been redone since.
- The GitHub CLI has no sign-in. Claude can commit and push when asked; the user opens the pull request.
- `.claude/launch.json` cannot be edited. Its `mock` server (port 5175) runs the app with sample data, and `mockups`
  (port 5190) serves the repository.
- The sample display code is in `src/preview/fixtures.ts`. In the Browser pane, enter it as key presses, not as text.
- An "Unauthorized" badge in the corner of the dev server belongs to Vite's developer tools, not to the app.

## Starting the next session

> Read `docs/handoff-display-tv-performance.md` and `docs/plan-display-tv-performance.md`, then build the delivery 3
> mockup, starting with the accusation.
