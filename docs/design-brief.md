# Design brief: less help text, icon-first actions (Lead and Display)

Source of truth: `docs/plan.md` (agreed in /grill-me). The previous briefs are `docs/design-brief-display-desk.md` (Display desk).

## 1. Job and audience
- **Surfaces:** Lead desk (`/lead`, Operate) and wall Display (`/display/:id`, Experience with Operate controls).
- **Problem:** the Lead desk explains itself in paragraphs and labels every action with a full phrase, so screens are tall and buttons bulky. The QR block shows a long URL to type by hand.
- **Job:** the host runs the game by glancing; the room reads the Display from across the room.

## 2. Direction
- **World unchanged:** noir editorial, "The Evidence Board". No new colour, radius or shadow.
- **Thesis:** words are for decisions, icons are for chores. The brass primary and "Revelar la solución" keep their words; everything routine becomes a 44px icon with a name.
- **Implementation consequence:** one shared `IconButton` (name + tooltip on hover/focus, long-press on touch) and one `HelpTip` ("?" popover). Lucide at 1.75px stroke is the single icon family.

## 3. Scope
- **Icon-only (Lead):** sign out, abandon (red, confirm dialog keeps wording), member remove, note edit/remove, evidence zoom/close, invite copy-link and regenerate.
- **Text stays:** one brass primary per screen, "Revelar la solución", "Generar código de invitación" before the first code, accuse flow, dialog confirmations, tabs (icon + label).
- **Display:** view switch shows the label on the active view only; sound is icon + state; "Volver al tablero" is a large icon button. Glyphs scale with the wall root.
- **Cut copy:** `roomLead`, `evidenceLead`, `board.intro`, `nextHintText`, `unlockHint`, `dangerTitle/Text`, `renewHint`, typed URL. Display-code and invite instructions move into "?" popovers.
- **Out of scope:** Detective, header chips, routes, data layer.

## 4. States
Disabled-by-scope buttons keep their name and carry the reason in `title`; copy success swaps to a check for 2s; clipboard failure reveals the link in a selected read-only field; pending states change the tooltip text (not the icon size); expired code returns to the text primary.

## 5. Constraints
44px targets (3rem+ on the wall), 8px gaps, nothing under 13px, 3px focus ring, reduced motion honoured, all copy in `src/i18n/es.ts`, `npm run lint` and `build` clean, coverage gate unchanged.
