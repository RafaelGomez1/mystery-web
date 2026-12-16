# Plan: Display performance and older TVs

Status: agreed in `/grill-me` on 2026-12-16. Delivery 1 built, waiting for the "before" numbers of the LG. Causes marked *(suspected)* come from reading the code and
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

## Delivery 2: join ticket and portrait selection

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

## Delivery 3: notes and the resting board

- Post-it and notebook: pen and eraser sweep whole lines, and words appear or fade line by line. Flat tool shadow, no
  crumbs. Sounds still match (`cues`).
- Board texture becomes a ready-made image. Post-its lose the real 3D tilt and keep a drawn curl and shadow
  *(suspected cost)*. Needs a before/after mockup.
- Anything from the "numbers first" list that missed the target.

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
