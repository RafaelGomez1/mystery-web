# Design brief: Lead Evidencias and Sala adopt the v3 desk

Source of truth: `docs/plan.md` (agreed in /grill-me on 2026-12-09, mockups approved). Visual authority: `docs/mockups/lead/{evidencias,sala}-v3.html` + `desk-v3.css`, translated to the noir tokens in `docs/noir-theme.md`. Previous brief: `docs/design-brief-lead-desk-v3.md`.

## 1. Job and audience
- **Lead (Operate)**, mid-game. **Evidencias:** find a document fast ("look at doc 5"), tell a receipt from a map at a glance, open it big. **Sala:** put the room screen on, invite friends, see who is at the table, sign out or abandon. Phone first, then laptop.

## 2. Outcome and proof
- Evidencias: every image is fully visible in its card (no crop), numbered across the whole case, grouped by stage with the current stage first.
- Sala: on a 1280×720 laptop the whole panel (code, invite, 6 detectives + the room screen, account) is on screen without scrolling. The QR opens in a small dialog the Lead can hold up to the table.
- Product truth: evidence files are always images (`documentUrl`, signed, 4 h); members come from `searchMembers` (LEAD, DETECTIVE, DISPLAY, no presence); invites expire (API `expiresAt`) but no countdown is shown.

## 3. Selected direction (established noir world, no new world, no new colour)
- **Evidencias:** the Investigación case-file card (mono tab on a flat surface) as a document card: tab "DOC NN", a 3:4 frame with `object-fit: contain` on the desk colour, name below. Stage section strips (mono label, rule, count). Implemented as a Lead-only `variant="files"` of `EvidenceGallery`, so the Detective and Display galleries do not change.
- **Sala:** a top row with a **ticket stub** (flat surface, dashed perforation, notches, vertical "PANTALLA") holding the brass code, and the **invite card**; then a strip and a roster of flat **ID badges**; then a slim **account row** pinned to the panel foot. The 2-column `.room` grid is removed.
- **Invite:** yellow "Generar código de invitación" is the one yellow action. A small native `<dialog>` (≈22rem, light sheet) with title "Únete a la mesa", the QR, "Escanéalo con el móvil. Vale durante 10 minutos.", a copy icon button and an X. Backdrop click and Esc close it. No timer, no renew icon, no manual-code field (the manual fallback stays only when the clipboard fails). Active card: "Invitación activa" + "Mostrar QR". Expired card: the existing message + "Generar un código nuevo".

## 4. Scope and boundaries
- Build: `Desk.tsx` Evidencias/Sala markup, `EvidenceGallery` (files variant), `InvitePanel`, `MembersList`, `lead.css`, `es.ts`, tests, e2e, screenshots.
- Untouched: Investigación, Tablero, Display and Detective surfaces, the evidence viewer behaviour, the remove-member confirmation, `AbandonButton`, `docs/mockups/`.
- Anti-goals: no polaroids or tilt on documents, stub or badges; no countdown; no full-screen QR on phones; no second yellow button.

## 5. States and ranges
- Evidencias: 0–30 images of any aspect; loading / error (unchanged notices); empty current stage (dashed slot); broken image (icon + "No se puede mostrar" in the frame); long names wrap.
- Sala: code stored / not stored (dashed "Por seguridad…" slot); invite idle / issuing / active (dialog open or closed) / expired / error; 1–8 members incl. a DISPLAY; remove disabled without scope; long detective names ellipsize with the full name available.

## 6. Interaction and layout
- Laptop (≥1024px): Evidencias auto-fill cards ≥13rem, scrolls inside main. Sala: stub | invite row, roster 3 per row (auto-fill ≥18rem), account at the foot.
- Phone: one column, bottom tab bar; Evidencias 2 cards per row; Sala order masthead, stub, invite, roster (1 per row), account. The QR dialog stays small and centred over the dimmed app.
- Focus: 3px brass ring; dialog returns focus to its opener on close.

## 7. Constraints
- Spanish only (`es.ts`), informal "tú". Dark only. Body ≥16px, nothing <12px, taps ≥44px. `prefers-reduced-motion` respected. React 19 client rules from `react-review`.
