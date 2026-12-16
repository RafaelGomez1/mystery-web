# Design brief: phone navigation, view tabs and a character without notes (Display)

Status: approved with empty state A. Mockup: `docs/mockups/display/mando-y-vacio.html` (working keys: arrows, `1`, `2`, `3`, Esc).

**Job.** A group across the room, one person holding a TV remote or a laptop. They must always know where the remote is
and which view they are in. Mode: Operate. The noir theme stays as it is; this is a refinement.

## 1. The raised phone keeps the arrows

- Today: the arrows look for the nearest control on the whole wall, so Left from "Llamadas" lands on Don Aurelio's
  polaroid while the phone stays up. Nothing holds focus in the phone (`remote.ts`, `move`).
- While focus is inside the raised phone (X included), arrows only move among its own controls. An arrow with nothing
  that way does nothing.
- Ways out: Back (from the phone's home screen it now takes one press, not two), `3`, or the X, which the arrows reach. Focus then goes to the selected tab, as today.
- `1`, `2` and `4` also put the phone away, so it never stays up over another view. A call keeps it up, as `3` does now.
- A phone that rises by itself (message, call) does not take focus from the board; the arrows can walk into it.
- R2 in `docs/tv-remote.md` changes: the raised phone is left with its X or Back, not by walking off its edge.

## 2. Ring and selected tab always agree

- Today: the yellow ring is focus and the lit tab is selection. The arrows move both; a number key moves only the
  selection, so the ring stays on the old tab.
- A number key moves focus to the tab it opens, from anywhere on the wall.
- If the wall changes view by itself (idle return, a new stage) while focus is on a tab, focus follows. If focus is
  elsewhere it is not taken to the tabs; the existing recovery handles a control that disappears.
- Only the selected tab has a filled brass number; the others are outlined. The current view is then readable even when
  the ring is elsewhere. The phone's `3` stays filled: it is not a view.

## 3. A character's notes

- The "Volver al corcho" tooltip goes, on hover, focus and long-press. The button keeps its arrow icon and its
  accessible name. Other icon buttons keep their tooltips.
- No notes: the white box goes. Title "Ni una nota", then "Lo que el inspector apunte sobre {{name}} se colgará aquí."
  Once the case is finished only the title shows, since nothing more will be added.
- Two versions in the mockup: **A**, dashed outlines where the post-its would hang; **B**, the words alone, large.
  **Chosen: A.**
- The backdrop becomes solid: the dimmed board showed through behind the words.
- Under 900px the notes go below a smaller photo. Today the column is about one letter wide, with or without notes.
- A first note arriving while the view is open replaces the empty state at once.

## Not touched

Board layout, post-its, the phone's screens and how it rises, sounds, the arrival and tape moments, Lead and Detective.

## Done when

- `e2e/tv-remote.spec.ts`: Left, Right, Up and Down never leave the raised phone; X, Back and `3` do; `2` with focus on
  Corcho, on a polaroid and in the phone ends with focus on Pruebas.
- Unit tests for the same rules, the empty state and its finished-case form; existing "Sin notas" assertions updated.
- Long names, many notes, and 375, 1280 and 1920 wide checked in a browser; reduced motion unchanged.
- `docs/tv-remote.md`, `docs/noir-theme.md` (folder tabs) and `docs/copy-noir.md` updated.
