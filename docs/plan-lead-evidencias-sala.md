# Plan: Lead Evidencias and Sala adopt the v3 desk

Agreed in /grill-me on 2026-12-09. Previous plan archived at `docs/plan-lead-desk-v3.md` (its decision 6 deferred these two tabs to this pass). Mockups to make (static review artifacts): `docs/mockups/lead/{evidencias,sala}-v3.html`, reusing `desk-v3.css` and `docs/mockups/shared/v3.css`. Serve them with the `mockups` launch config (port 5190). Nothing is built until the user approves the mockups at 375×812 and 1280×720.

Status: **built on 2026-12-09** (e2e and `npm run screenshots` not run: Chromium cannot launch in the agent sandbox). Mockups approved on 2026-12-09 (`docs/mockups/lead/evidencias-v3.html`, `sala-v3.html`; state bar at the bottom, H hides it). Found while mocking: at 1280×720 Sala only fits 3 badges per row (7 badges incl. the room screen) with the badge meta in sans, not mono, and a tighter vertical rhythm. New copy: the dialog title "Únete a la mesa" and its line "Escanéalo con el móvil. Vale durante 10 minutos." Revised after review: the QR dialog is small everywhere and has no expiry counter.

## Decisions

### Scope
1. **Only the Lead's Evidencias and Sala panels** (`src/pages/Desk.tsx`, `src/styles/lead.css`, `src/i18n/es.ts`, tests, screenshots). The shared `EvidenceGallery` changes only through `.lead`-scoped styles and small markup hooks. Display, Detective, Investigación and Tablero are untouched.
2. **Evidence files are always images** (even when the image shows a document), so the `<img>` thumbnails and the zoom viewer stay. No PDF handling.
3. **The fixed 2-column Sala grid (`.lead .room`) goes**, and each panel gets its own full-width layout beside the rail, like Investigación and Tablero.

### Evidencias
4. **Document cards:** the Investigación case-file card (mono tab on a flat surface). Tab "DOC NN", one zero-padded running number for the whole case (stage 1 first, API order), so a document keeps its number when later stages unlock. No polaroids or tilt.
5. **Framing:** the preview is a fixed **3:4 portrait frame with `object-fit: contain`** on the dark surface, so a tall receipt or a wide map is never cropped. The name sits below. The viewer still opens the full image with zoom.
6. **Grouping:** one **section strip** per unlocked stage: mono label ("ETAPA 03 · ACTUAL" / "ETAPA 02"), a thin rule and a count ("4 documentos"). Newest stage first. The "Pruebas" heading is removed (the masthead already says Evidencias).
7. **Sizing:** auto-fill grid, about 13rem minimum per card on laptops (same as the Investigación cards), 2 per row on phones. The panel scrolls inside the main area. The 1280×720 no-scroll rule does not apply here.
8. **States:** an empty current stage shows a dashed-outline slot (the Tablero empty device) with the existing "Esta etapa no tiene pruebas nuevas". A broken image keeps its card and tab, with the folder icon and "No se pudo cargar" in the 3:4 frame (existing refetch-once behaviour). Loading and error notices are unchanged.

### Sala
9. **Layout (laptop):** a top row with the **display-code ticket stub** and the **invite card** side by side, then a full-width **roster of detectives as ID badges**, then a **slim account row** (avatar, name, "Sesión iniciada", "Cerrar sesión"). The abandon icon stays on the masthead row. Fits 1280×720 without page scroll with 6 detectives and the invite idle or active.
10. **Ticket stub:** label "Pantalla de la sala" with the help tip, the code in big brass mono split 4 + 4 (screen reader reads it digit by digit, as today), and a one-line hint. On a device that did not open the case (no stored code) it shows a dashed outline with the existing "Por seguridad, el código solo se muestra al abrir el caso."
11. **Invite:** the yellow "Generar código de invitación" stays the panel's one yellow action. Generating opens the **QR in a small dialog** over Sala, on every screen size (never full-screen): title, QR, the line "Escanéalo con el móvil. Vale durante 10 minutos.", a copy icon button and an X close button. A click on the backdrop also closes it, and the app stays visible behind it. **No expiry counter anywhere**: no timer in the dialog or the card, no renew button and no manual-code field in the dialog. While an invite is active, the card in the row shows "Invitación activa" and a "Mostrar QR" button that reopens the dialog. Expired state stays as today, inside the card.
12. **Roster badges:** flat badge cards: initial avatar, name, "Desde las HH:MM", and the remove icon button (never on the Lead's own "Líder (tú)" badge). Auto-fill grid, 3 per row on a laptop, 1 per row on phones. The count line ("N detectives en la investigación…") moves into the section strip.

### Phones (under 1024px, mocked at 375×812)
13. **Evidencias:** masthead, then the stage strips with 2 cards per row.
14. **Sala:** one column: masthead (with abandon), ticket stub, invite card, roster badges, account row. The QR dialog is the same small card, centred over the dimmed app.

### Mockups
15. Evidencias uses deliberately mixed synthetic images: a tall receipt, a wide station map, a portrait letter, a square photo, and one broken image, across at least two stages, plus an empty current stage variant.
16. Sala shows 6 detectives plus the room screen, an active invite, and the QR dialog open, plus the no-stored-code stub variant.

### Rules that still apply
These come from `docs/noir-theme.md`:
- Dark only, existing tokens, no new colours.
- One yellow action per panel.
- Tilt, pins and stamps only on desk objects. The document cards, stub and badges stay flat and level.
- Body text at least 16px, nothing under 12px, tap targets at least 44px.
- `prefers-reduced-motion` respected.
- Copy only in `src/i18n/es.ts`, informal "tú".

## Done means
- `npm run lint`, `npm run build` and `npm run test:coverage` (90/85) pass.
- `react-review` has no open P0–P2 findings.
- Unit and e2e tests updated (`EvidenceGallery`, `Desk`, `InvitePanel`, `MembersList` and the related e2e specs).
- `npm run screenshots` regenerated.
- Every screen checked in a browser at 375×812, 1280×720 and 1920×1080.
- Branch `feat/lead-casos-v2`, one focused commit, no push or PR.
