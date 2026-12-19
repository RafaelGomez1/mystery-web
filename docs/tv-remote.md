# TV remote rules (Display)

The Display runs on TVs whose remote has no pointer. Everything on it (join, wall, overlays, dialogs, status screens)
must work with **six inputs only**: Up, Down, Left, Right, OK (`Enter`) and Back.

Not available, so never the only way to do something: `Tab`, a mouse or pointer, hover, letter keys (`P`), number
keys (some remotes have them, many do not).

Back arrives under different names: `Escape`, `Backspace`, `GoBack`, `BrowserBack`, key code `461` (LG webOS) and
`10009` (Samsung Tizen).

Arrows and digits can arrive under other names too: `Left`/`Up`, or an empty or `Unidentified` `key` with only a key
code. `src/display/remoteKeys.ts` is the one place that names them; compare `event.key` with the standard names only
and let it do the rest. To see what a TV really sends, open any Display address with `?keys`.
To see how well it moves, open it with `?perf`.

## Rules

| # | Rule | If broken |
|---|---|---|
| R1 | Every enabled control is reachable with the arrows from where focus rests. | P0 |
| R2 | No dead ends: from any focused control the arrows lead back out of its area (list, panel). Inside a modal dialog or the raised phone they stay, and reach every control, the close button included. | P0 |
| R3 | OK does what a click does: use `<button>` or `<a>`, never a click or pointer handler alone. | P0 |
| R4 | A shortcut (`P`, `1`-`3`) is an extra. The same action has an on-screen control under R1. | P0 |
| R5 | Something is always focused: on load, after a dialog or overlay closes, and when the focused element goes away. | P1 |
| R6 | Back goes up one level. Every Back name above is handled in one shared place, not per component. On the wall it never leaves the page. | P1 |
| R7 | No text fields on the Display: many TVs keep every remote key for their own keyboard while one has focus, whatever `inputMode` says. What a remote must type has an on-screen pad, and number keys are read from the page. | P0 |
| R8 | The focused control is visibly marked from across a room. | P1 |
| R9 | An arrow moves toward what is on screen in that direction, not to the next item in the DOM. | P2 |
| R10 | On the wall, an arrow stays in its section; only the steps under Sections lead out. | P1 |

## Sections of the wall

Arrows move within a section and stop at its edges. These are the only ways out:

| From | Left / Right | Up | Down |
|---|---|---|---|
| View (board, evidences, accusation) | stop | the selected tab | stop |
| Tabs | switch view | mute | into the view |
| Mute | Left: the selected tab | stop | the column beside the board |
| Column (notebook arrows, phone) | Left: the selected tab | mute | stop |

A closed case has no tabs: from mute, Down goes into the view and Left to the column; Up from the view goes to mute.

On a finished case, `Volver al inicio` (`.band__leave`) is in the mute section with the sound button: Left and Right
move between the two, and Up from the view always lands on it. It takes focus once the finale is over, and OK asks
before leaving, with focus on `Cancelar`.
A new control on the wall belongs to one of these sections (`sectionOf` in `remote.ts`), or it breaks R10.

## Opening scene (la escena inicial)

Until stage 1 unlocks the Display shows no wall (no tabs, board, notebook or phone), so none of the wall sections apply:

| Screen | Focus | Notes |
|---|---|---|
| Waiting room, "La escena no aparece" | The sound button, the only control | Arrows and Back do nothing; number keys do not pick views |
| Film | Nothing: no control exists | Keys do nothing, Back is held by `useBackGuard`; the film is a bare `<video>` without controls |
| "Todo listo" (play refused) | `Reproducir`, OK plays | Reuses the `.gate` dialog, so the arrows stay in it |
| After the film | Nothing | Dark, "Central abre la etapa 1…" until `stage.unlocked` |

Cases: `e2e/tv-remote.spec.ts` (`opening scene, …`).

## How it works

`src/display/remote.ts` (`useRemote`, mounted by the join screen and the wall) moves focus by screen position and turns
a TV's Back into `Escape`. Do not add arrow handlers to a component: handle an arrow only when it does something other
than move (the view tabs do), and call `preventDefault` when you do. An overlay that must hold focus gets
`role="dialog"` with `aria-modal`, or `data-remote-scope`.

Many TV browsers take Back for themselves and go back in history instead of sending a key. `useBackGuard` (the
wall only) keeps a spare history entry and hands that Back to the page, so a stray press cannot disconnect the
screen. Do not add history entries elsewhere on the wall without checking it.

The phone on the wall is opened with its `3` circle (or the `3` key), and `3` puts it away again: it goes down the way it came up, keeping its screen until it lies docked. A call keeps it up. While focus is in the raised phone the arrows stay in it (`PHONE_UP` in `remote.ts`): the ways out are its X, Back and `3`. A phone that rises by itself does not take focus; the arrows reach it as part of the column. While it lies docked, the arrows skip the
buttons on its screen: they are below the edge.

A number key (`1`, `2`, `4`) moves focus inside the view it opens, onto what was last focused there or its first
control, and puts the phone away (not during a call). A view with nothing to land on yet keeps focus on its tab until
something appears or a key is pressed. When the wall changes view by itself, focus goes to (or stays on) the new tab.

## How to prove it

- `e2e/tv-remote.spec.ts` walks each screen with the arrows and lists what cannot be reached or left.
- A change that adds or moves a Display control, screen, overlay or dialog adds or updates a case there.
- Test with remote inputs only. `Tab`, `click()` and hover prove nothing about a TV.
- Never add `fixme` or `skip` to get a run green.
- The test runs in desktop Chromium, where a focused text field works normally: it cannot show the R7 trap, only that no field is there. It does not replace a try on a real TV, and it does not check R3, R6, R8 or R9.
