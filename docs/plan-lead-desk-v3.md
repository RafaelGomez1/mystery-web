# Plan: wide Lead desk and roomier Display board (v3)

Agreed in /grill-me on 2026-12-09. Previous plan archived at `docs/plan-lead-casos-v2.md`. Mockups (static review artifacts): `docs/mockups/lead/{investigacion,acusacion,tablero}-v3.html` + `desk-v3.css`, `docs/mockups/display/{tablero,acusacion}.html` + `wall.css`, shared `docs/mockups/shared/{v3.css,cast.js}`. Serve them with the `mockups` launch config (port 5190). Nothing is built until the user approves the mockups.

Status: **all mockups approved on 2026-12-09** (laptop, phone and Display), with note form **B (police report slip)**.

## Decisions

### Lead (laptop first; phones keep the single column)
1. **Layout:** each section gets its own full-width layout beside the rail instead of the shared 2-column grid. Smallest laptop size that must not scroll the page: **1280×720**.
2. **Investigación:**
   - The hints and the solution become **case-file cards** (a mono tab plus a flat surface body), side by side.
   - A sealed card shows redaction bars and a grey "SIN REVELAR" stamp, and the hint text is never in the DOM. The solution is an envelope stamped "CONFIDENCIAL".
   - "Revelar pista N" sits on the next sealed card, and "Revelar solución" on the envelope, both as secondary buttons.
   - The yellow card keeps only the stage-level actions: unlock the next stage, or "Iniciar acusación" after the last stage.
3. **Acusación:**
   - The "Lo revelado" dropdown that is always empty is removed. Revealed hints go in a one-line strip with "Ver todo", shown only when something was revealed.
   - All portraits sit in **two centred rows** sized by row height, so every suspect is on screen.
   - Picking a portrait shows a bottom bar with who is picked, "Cambiar" and the yellow "Acusar a X".
4. **Tablero:**
   - The new-note form is a **police report slip** ("Parte de observación Nº 00N"): a paper desk object, typed in mono, with a brass clip and a slight tilt. Its rows are Caso and Sobre, then the typed observation, with the agent name and a character count in the footer.
   - The suspect is picked from a **mugshot grid** ("Nota general" plus one per character) instead of a `<select>`.
   - The yellow "Archivar en el tablero" button is the panel's one yellow action.
   - The board is a grid of **suspect folder cards** ("Generales" first), each with its notes and edit/delete icon buttons. There is an empty state with a dashed outline.
5. **Phones (under 900px wide, mocked at 375×812):** everything goes in one column and the page scrolls.
   - The rail becomes a bottom tab bar, with a 3px brass top rule on the active tab.
   - Investigación: the masthead, then the yellow card, then the stacked cards with full-width reveal buttons.
   - Acusación: the header stacks, and the revealed hints list vertically. Portraits go three per row, and the accuse bar sticks just above the tab bar with a full-width yellow button. "Cambiar" is hidden on phones, where tapping another portrait changes the pick.
   - Tablero: the slip, then the mugshots, then a full-width "Archivar" button, then the suspect folders in one column.
6. **Out of this pass:** Evidencias and Sala keep their layout and adopt the pattern later.

### Display
7. **Tablero:**
   - The board takes about 2/3 of the width and the **notebook** about 1/3. The notebook holds the general notes in handwriting, and suspect notes stay as post-its on the board.
   - The **phone is docked**: only its top (time plus newest notification, with an unread badge) peeks out of the bottom of the notebook column.
   - On an incoming call or new message, the phone rises to full size over a dimmed notebook, then drops back.
8. **Acusación:**
   - The phone and the notebook are hidden, and every portrait is on screen in two centred rows.
   - A call or message arriving during the accusation peeks in from the bottom-right corner, then drops back.
9. **View tabs:** manila **folder tabs** on the board's top edge (Tablero 1 / Evidencias 2 / Acusación 3), with the active tab joined to the felt. The remote's left and right keys work the same as today.
10. **Out of this pass:** the Evidencias view itself is not redesigned.
11. **Scaling:** rem scales with the screen (`min(100vw/80, 100vh/45)`, 16px at 1280×720), so the layout is the same from a laptop to a TV.

### Rules that still apply
These come from `docs/noir-theme.md`:
- Dark only, using the existing tokens with no new colours.
- One yellow action per panel.
- Tilt, pins and stamps only on desk objects (the slip, polaroids, post-its, notebook, phone).
- Body text at least 16px, nothing under 12px, tap targets at least 44px.
- `prefers-reduced-motion` respected.
- Copy only in `src/i18n/es.ts`.

## Notes for implementing
- The portraits in the mockups are drawn placeholders. The real ones come from the case API.

## Done means
- `npm run lint`, `npm run build` and `npm run test:coverage` pass.
- `react-review` has no open P0–P2 findings.
- The e2e and unit tests are updated.
- `npm run screenshots` is regenerated.
- Every screen was checked in a browser at 375×812 (Lead), 1280×720 and 1920×1080.
