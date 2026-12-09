# Design brief: wide Lead desk and roomier Display board (v3)

Source of truth: `docs/plan.md` (agreed in /grill-me on 2026-12-09, mockups approved). Visual authority: `docs/mockups/lead/{investigacion,acusacion,tablero}-v3.html`, `docs/mockups/display/{tablero,acusacion}.html`, translated to the noir tokens in `docs/noir-theme.md`. Previous briefs: `docs/design-brief-lead-casos-v2.md`, `docs/design-brief-culprit-selection.md`, `docs/design-brief-display-desk.md`, `docs/design-brief-icon-first-actions.md`.

## 1. Job and audience
- **Lead (Operate):** the game master. On a laptop they run the stage loop, the accusation and the board without wasted width or page scroll. On a phone (the first device) the same tasks work in one column with the bottom tab bar.
- **Display (Experience, Operate controls):** the room reads it from the sofa. The board and the notebook carry the investigation, and the phone appears only when it has something to say.

## 2. Outcome and proof
- **Lead Investigación:** the Lead sees at a glance what is open and what is sealed, and the single next step. Success: the next reveal button sits on the thing it opens, and the yellow card is the only primary action.
- **Lead Acusación:** every suspect is visible together at 1280×720, and the pick plus "Acusar" sit in one bar.
- **Lead Tablero:** writing a note feels like filing a police report on a suspect, not filling in a contact form. Notes read as one folder per suspect across the width.
- **Display:** the notebook is a third of the wall and readable from the sofa. The phone peeks in its corner and rises for a call or message. During the accusation, every portrait is on screen with no phone.

## 3. Selected direction (inside the established noir world, no new world)
- **Same tokens and type** (`tokens.css`, `docs/noir-theme.md`). No new colour except mockup values that already exist as desk-object tokens (sheet, post-it, polaroid, metal).
- **Desk objects carry the theme:** case-file cards with a mono tab (like the case-list folder), a sealed envelope for the solution, a typed report slip with a brass clip, and manila folder tabs on the Display board. Panels stay flat.
- **Implementation consequences:**
  - `StageActions` renders the card row and a stage-level yellow card.
  - `AccusePanel` gets a bar layout.
  - `AccusationGrid` gains a fit-to-height mode (container query) shared by the Lead (from 1024px) and the Display.
  - `Board` gets a slip composer with a mugshot radio group and a folder grid.
  - `ViewNav` moves onto the board's edge.
  - `PhoneDevice` exposes a raised state, and the dock overlays the notebook column.

## 4. Scope and boundaries
- **Build:** Lead Investigación (stage cards, yellow card, revealed strip during the accusation), Lead Acusación layout, Lead Tablero (slip and folders), Display board (notebook column of 1/3, docked phone), Display accusation (phone hidden, fit grid), Display folder tabs.
- **Untouched:** Lead Evidencias and Sala layouts, the Display Evidencias content, the phone's apps and screens, the deskLayout scatter algorithm, the API and the event flow, routes, and the Detective surface.
- **Anti-goals:** no second yellow action in a panel, no tilt on panels, no hint or solution text in the DOM before it is revealed, no new features.

## 5. States and ranges
- **Hints:** 0 to 4 per stage. Show the cards first, then the solution envelope; with 0 hints, only the envelope.
- **Characters:** 4 to 12. The grid uses 1 row up to 5 characters, then 2 rows (`ceil(n/2)` columns).
- **Notes:** 0 to 50, in "Generales" plus one folder per character with notes, with an empty state.
- **Yellow card states:**
  - Stage live: unlock disabled, with the reason "reveal the solution first".
  - Stage solved: unlock enabled.
  - Last stage, accusation not started: "Iniciar acusación".
  - Accusing: the card is gone, replaced by the revealed strip and the accusation.
- **Missing permission (scope):** every button stays disabled with its reason, as today.

## 6. Interaction and layout
- **Lead from 1024px:** the app fills the viewport height and the main area scrolls on its own.
  - The Acusación fills the height (grid fits).
  - The Tablero is a 21rem composer column plus an auto-fill folder grid.
  - The Investigación is the masthead plus the yellow card, then the card row.
- **Lead under 1024px:** one column, as in the approved phone mockups. Portraits go 3 per row (2 under 400px wide), and the accuse bar sticks above the tab bar with "Cambiar" hidden.
- **Display from 900px:**
  - The body is one column. The board view is `dk-desk` with the board (2fr) and the notebook (1fr).
  - The dock is absolutely positioned over the right third. A docked phone peeks from the bottom of the notebook column; a raised phone (ringing, banner, any screen but the lock screen, or focus inside it) sits centred over a dimmed column.
  - In the Evidencias and Acusación views, a docked phone hides below the edge and rises the same way.
- **Display under 900px:** unchanged (floating phone button).
- **Motion:** transform and opacity only, 640ms rise, collapsed under reduced motion.

## 7. Constraints and open decisions
- **Unlock rule:** unlock requires the solution (`SOLUTION_NOT_REVEALED`), so the live yellow card shows unlock disabled with a reason. This is a deviation from the mockup, which showed it enabled.
- **Wall root scaling:** stays as it is in `tokens.css` (20px at 1280, 28px at 1080p, 56px at 4K). It replaces the mockup's formula with the same intent.
- **Copy:** all copy in `src/i18n/es.ts`.
- **Accessibility:** a 44px tap floor, 12px minimum text, and visible focus that a TV remote can reach (the folder tabs are still a `tablist` with arrow keys and 1 to 3).
