# Plan: Display performance and older TVs

Status: agreed in `/grill-me` on 2026-12-16. Delivery 1 is live and the LG was measured on 2026-12-17.
Delivery 2 is live and was measured on the LG:
the ticket passes, portraits do not yet. Causes marked *(suspected)* come from reading the code and
have not been measured on a TV.

## Problem

On a 2026 LG (deployed site, built-in browser), worst first:

1. The join ticket (`ArrivalMoment`) prints unevenly.
2. Moving between portraits on the board is slow.
3. Notebook and post-it writing, editing and removing could be smoother.

Separately, the build targets Chrome 111, so TVs from 2021 and earlier cannot parse it, and 2022-2023 TVs lack CSS it
relies on (container units, `:has()`, `dvh`, standalone `rotate`/`translate`/`scale`).

## Decisions

- **Support:** TVs from 2022 on. Floor: Chrome 85 (Samsung 2022); LG 2022 is Chrome 87.
- **Older TVs:** a "this browser is too old, connect a laptop by HDMI" screen, in plain HTML and old-style JavaScript so
  it works where the app cannot start.
- **One version:** every TV gets the same lighter Display. No device detection.
- **Numbers first:** the post-it crumple, tape moments, solution reveal, finale and phone rise are measured, and change
  only if they miss the target.
- **Mockups:** every visible change is approved as an HTML mockup (phone, laptop, TV) before it is built, and the
  animated ones are tried on the LG.

## Targets

| | Selection visible after a key press | Animations |
|---|---|---|
| 2026 LG | within 100 ms | no freeze over 100 ms |
| 2022 TV | within 200 ms | may drop frames, never block the remote or delay the game |

## Delivery 1: `?perf` readout

- Works like `?keys`: hidden unless typed, read once so it survives the way from the code screen to the wall.
- Shows browser version, commit, viewport, pixel ratio, key-to-paint delay, dropped frames and longest freeze, and
  keeps the worst figures per named animation on screen to be photographed. Nothing is sent anywhere.
- Must be cheap enough not to distort what it measures.
- **Then:** "before" numbers on the LG, including the join ticket with OK pressed at once and after about 15 s. If
  waiting makes it smooth, loading is the main cause; if not, the animation itself is.

## "Before" numbers (2026 LG, 2026-12-17, commit `0957f45`)

Chrome 132, viewport 1536x856 at 1.25x, 4 cores. Longest freeze in ms, then frames lost. `?perf` keeps the worst run of
each figure, so these say "too slow", not how often. Post-it and notebook actions ran once per session.

| | Session 1 | Session 2 |
|---|---|---|
| Sound question | OK at once | OK after 16 s |
| Ticket: print | 683, 75% | 383, 77% |
| Ticket: flight | 67, 24% | 100, 26% |
| Portrait change | 620, 96% (31 moves) | 428, 96% (14 moves) |
| Post-it: write / edit / throw away | 817, 75% / 550, 73% / 683, 93% | 467, 63% / 417, 67% / 550, 87% |
| Notebook: write / edit / delete | 500, 90% / 400, 80% / 350, 81% | 433, 88% / 422, 85% / 362, 81% |
| Phone | 250, 41% (6 moves) | 33, 2% (2 moves) |
| Key to screen, portrait: median / worst | 44 / 372 | 37 / 213 |
| Key to screen, other: median / worst | 26 / 1939 | 17 / 242 |

A second ticket in session 1, without reloading the page, lost 92%.

- Loading causes the longest stalls (683 to 383 ms, and the 2 s key press), but waiting did not lose fewer frames: the
  print itself is too heavy. Both need fixing.
- The post-it crumple missed the target, so it is simplified in delivery 3.
- The phone disagrees between sessions: measure it again after delivery 2 before touching it.
- The flat board moved from delivery 3 to delivery 2, as the suspected cost shared by ticket, portraits and notes. The
  mockup proved it for portraits only (below).
- `?perf` needs a typical figure for animations, and must not count closing a character's card as a portrait change.

## Mockup numbers (same LG, `docs/mockups/display/ligero/`, "Medir")

Longest freeze in ms, typical and worst, then frames lost.

| | As today | Flat board only | All light |
|---|---|---|---|
| Portrait (16 moves) | 94 / 241, 48% | 39 / 53, 39% | 25 / 96, 3% |
| Ticket (2 runs) | 51 / 51, 22% | 55 / 55, 29% | 29 / 29, 1% |

- The flat board halves the portrait freezes and does nothing for the ticket; the light ring and ticket do the rest.
- The app's ticket is far worse than the mockup's copy of it (383 ms, 77%), so more than the drawing is at work while it
  prints *(suspected: the wall's reads and photos, and the ~60 sound nodes per printed line)*. Delivery 2 moves all of
  it out of the way; only the LG can say whether that was it.

## Delivery 2: join ticket, portrait selection and flat board

**Board:** the felt texture becomes a ready-made image on a layer of its own. Same look, approved as a before/after mockup
(`docs/mockups/display/ligero/`).

**Load earlier**

| Moment | Work |
|---|---|
| Typing the code | `DisplayLive` code and fonts, after the sounds |
| Code accepted (0.7 s stamp) | Request case, characters and notes |
| Sound question | Decode portraits, draw the board |
| OK pressed | Print if ready; otherwise the idle printer waits, up to about 3 s |

A failed or late read must never block the way in: past the cap the ticket prints without the missing lines, as today.

**Print:** the sheet is laid out at full size and slides up line by line, with no per-letter reveal and no growing sheet.
The sound, the tear-off and the values flying to the header stay. `Teletype` is shared with the Detective's join: check
it there too.

**Portrait selection:** the yellow ring appears in the same frame. No rotation, lift, shadow change or transition on
focus. Cut the work per arrow press in `remote.ts`, which re-measures every control each time *(suspected)*.

**Then:** measure again on the LG.

### "After" numbers (same LG, 2026-12-17, commit `58cb34c`, one full case)

Freeze in ms, typical and worst, then frames lost in the worst run. Runs in brackets.

| | Before (worst) | After |
|---|---|---|
| Ticket: print / flight | 683, 75% / 100, 26% | 74, 5% / 50, 21% |
| Portrait change | 620, 96% | 133 / 183, 82% (15) |
| Key to screen, portrait: median / worst | 44 / 372 | 15 / 42 |
| Key to screen, other: median / worst | 26 / 1939 | 21 / 705 |
| Post-it: write / edit / throw away | 817 / 550 / 683 | 183, 55% / 300, 64% / 467, 87% |
| Notebook: write / edit / delete | 500 / 422 / 362 | 117, 53% / 250, 66% / 200, 63% |
| Phone | 250, 41% | 50 / 83, 48% (6) |
| New stage | - | 200, 40% (2) |
| Solution | - | 117, 36% (2) |
| Accusation | - | 967, 51% (1) |
| Finale | - | 233, 12% (1) |

- The ticket meets the target, in the app as in the mockup.
- Portraits miss it (the mockup's typical freeze was 25 ms). The key is answered at once, so what is slow is redrawing
  the board *(suspected)*: the ring was the polaroid's outline. It is now a layer of its own (`FocusRing`) that moves
  over an untouched board. To be measured.
- Accusation is the worst of all. Suspects, from reading the code: every card has two `drop-shadow` filters, the board
  still has the inset blur the cork board lost, and everything is first drawn while the tapes land.
- What the 705 ms key was is unknown: `?perf` does not say which key.

## Delivery 3: accusation, notes and the resting board

Order agreed on 2026-12-17: accusation, post-its, notebook. One mockup and one LG test each.

- Accusation: same scene, cheaper. Tape without a filter; the suspects' board with box shadows and no inset blur, mounted
  behind a fully opaque dark while "¿Quién fue?" holds still, with its images loaded before *(suspected: today it is
  mounted as the first strip flies in)*. The shake is compared on and off. Mockup: `docs/mockups/display/acusacion-ligera/`,
  first LG figures below.

  First version on the LG (2026-12-17, 3 cold runs each, 6 suspects). Typical / worst freeze in ms, frames lost:

  | | With the shake | Without it |
  |---|---|---|
  | As today | 364 / 420, 21% | 352 / 421, 21% |
  | Light tape only | 355 / 404, 16% | 385 / 409, 14% |
  | Light board only | 275 / 333, 22% | 325 / 338, 21% |
  | Late change only | 356 / 373, 28% | 207 / 225, 26% |
  | All light | 136 / 193, 20% | 116 / 133, 13% |

  No part is enough alone, and all together still miss 100 ms. What is left is the change of board itself (1.6 s in, with
  the strip still). The app is slower than its mockups (967 ms, 1 run), so the mockup has to land well under the target.
  Second version on the LG (same day, no shake, 3 cold runs each; with sounds, a new reading of the game's state and
  1200 px photos). "In", "still" and "out" are the worst freeze in each part of the moment, in ms:

  | | Typical / worst | In | Still | Out | Lost |
  |---|---|---|---|---|---|
  | As today | 353 / 398 | 398 | 67 | 47 | 24% |
  | First light version | 112 / 118 | 66 | 118 | 28 | 14% |
  | + board in steps | 132 / 138 | 54 | 138 | 26 | 22% |
  | + lighter way out | 118 / 142 | 59 | 142 | 18 | 14% |
  | Both | 113 / 148 | 59 | 148 | 23 | 19% |

  Everything that moves is under 100 ms. What is over it happens while the strip stands still and nothing can be seen to
  stop. The board in steps and the lighter way out did not help and cost more code: **approved on 2026-12-17: the
  first light version, without the shake**, accepting that one hidden freeze. Live since pull request 25.

  In the app on the LG (2026-12-17, commit `636e082`, one full case). Freeze in ms, typical / worst, then frames lost in
  the worst run. Runs in brackets. The user sees it as much better overall.

  | | Before (`58cb34c`) | After |
  |---|---|---|
  | Accusation | 967, 51% (1) | 150, 22% (1) |
  | Solution | 117, 36% (2) | 100 / 100, 35% (2) |
  | New stage | 200, 40% (2) | 233 / 233, 33% (2) |
  | Finale | 233, 12% (1) | 367, 10% (1) |
  | Ticket: print / flight | 74, 5% / 50, 21% (1) | 133, 14% / 67, 26% (1) |
  | Phone | 50 / 83, 48% (6) | 50 / 133, 51% (12) |
  | Key to screen, other: median / worst | 21 / 705 | 34 / 2036 (21) |

  - The accusation is close to its mockup (118 to 148 ms, all of it while the strip stands still). `?perf` does not say
    in which part of a moment a freeze falls, so that it is the hidden one here too is *(suspected)*.
  - Solution now meets the target. New stage did not improve with the lighter tape.
  - Finale, ticket and phone came out worse than before, with one run each for the first two: not known whether it is
    noise. The finale builds its end board behind a black screen, where a freeze cannot be seen *(suspected)*.
  - New stage: the wall changes to the evidences as the tape flies in, and to the new stage as it tears *(suspected
    cause, the same fault the accusation had)*. Built on `display-light-new-stage`: both changes are made while the
    strip is held taut, 350 ms longer than before, over a fully opaque dark. **Not yet measured on the LG.**
  - Not exercised, so still unmeasured: portrait moves with the ring of delivery 2b, post-its and notebook.
- Post-it and notebook: pen and eraser sweep whole lines, and words appear or fade line by line. Flat tool shadow, no
  crumbs. Sounds still match (`cues`).
- Post-its lose the real 3D tilt and keep a drawn curl and shadow *(suspected cost)*. Needs a before/after mockup.
- The post-it crumple is simplified.
- One mockup covers post-its and the notebook, because they share the pen and the eraser
  (`docs/mockups/display/notas-ligeras/`, agreed on 2026-12-17). It shows two ways to throw a post-it away: a paper ball in
  six ready-made drawings, or the flat sheet flying to the basket. The ball was chosen on 2026-12-17.
  - Measured on the LG (Chrome 132, 1536x856 at 1.25x, version 2 of the mockup, two sessions of 3 runs each). Freeze in
    ms, typical / worst, then frames lost:

    | | Today | Light |
    |---|---|---|
    | Post-it: write | 96 / 113, 55% and 65 / 76, 52% | 39 / 52, 13% and 44 / 56, 10% |
    | Post-it: edit | 108 / 159, 61% and 85 / 97, 60% | 93 / 95, 15% and 109 / 115, 14% |
    | Post-it: throw away, ball | 179 / 180, 81% and 166 / 171, 80% | 104 / 126, 12% and 117 / 130, 11% |
    | Post-it: throw away, flat sheet | - | 101 / 113, 8% and 92 / 119, 10% |
    | Notebook: write | 70 / 71, 48% and 61 / 97, 49% | 56 / 72, 8% and 44 / 51, 10% |
    | Notebook: edit | 134 / 167, 60% and 129 / 136, 60% | 50 / 63, 8% and 47 / 49, 8% |
    | Notebook: delete | 103 / 116, 61% and 116 / 138, 62% | 41 / 44, 7% and 34 / 38, 5% |

  - The notebook and writing a post-it pass with room to spare. Editing and throwing away a post-it do not: their worst
    freeze comes in the first 6% of the animation.
  - Version 3 draws every post-it and portrait on a layer of its own ("Capas propias"). Measured on the LG, 5 runs each.
    Typical / worst, frames lost, and the worst freeze in the 600 ms after the end ("Después"), which `?perf` does not count:

    | | Version 2 | Own layers |
    |---|---|---|
    | Post-it: write | 40 / 48, 8%, after 173 | 39 / 46, 8%, after 28 |
    | Post-it: edit | 91 / 98, 12%, after 76 | 50 / 50, 10%, after 31 |
    | Post-it: throw away, ball | 110 / 126, 9%, after 27 | 35 / 49, 7%, after 24 |
    | Post-it: throw away, flat sheet | - | 31 / 50, 4%, after 21 |

  - So the cost was the board being drawn again whenever a note left or joined it. With own layers all post-it actions
    stay at 50 ms or less, and the ball costs no more than the flat sheet.
  - Built in the app on `display-light-notes` (`handwriting.ts`, `noteMotion.ts`, `src/styles/postit/`). *Not measured on
    the LG yet.*
- From the "numbers first" list, what missed the target, worst first: accusation, finale, new stage, solution.

## Delivery 4: 2022 TVs

- Lower the build target to Chrome 85, with CSS fallbacks for what is missing there. The target is shared, so check Lead
  and Detective as well.
- An automated check that fails on code or CSS too new for Chrome 85.
- The "browser too old" screen.
- Check loading, layout and remote use in LG's webOS TV 22 simulator, and Samsung's Chrome 85 separately. A simulator
  says nothing about real speed.
- **2022 support is only promised after one session on a real 2022 TV.**

## Every delivery

- Own branch; the uncommitted admin changes stay out of it.
- `npm run lint`, `npm run build`, tests and `react-review` as in `CLAUDE.md`; remote-only check, with its case in
  `e2e/tv-remote.spec.ts`.
- Update `docs/noir-theme.md` where behaviour changes (board effects, board motion, arrival, display objects).
- Reduced motion keeps working.
