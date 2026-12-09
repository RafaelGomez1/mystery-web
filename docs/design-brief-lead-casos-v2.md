# Design brief: Lead case list as casos-v2 folders

Source of truth: `docs/plan.md` (agreed in /grill-me). Visual authority: `docs/mockups/lead/casos-v2.html` + `dossier.css`, translated to the noir tokens in `docs/noir-theme.md`. Previous briefs: `docs/design-brief-culprit-selection.md`, `docs/design-brief-display-desk.md`, `docs/design-brief-icon-first-actions.md`.

## 1. Job and audience
- **Surface:** `/lead` index (`CaseList`), mode **Operate**. The signed-in Lead on a phone, laptop or tablet, right before a game night.
- **Job:** find the case to play and open it. With one case this is a single tap; with several, pick the right folder.

## 2. Outcome and proof
- Success: the Lead sees "this is my case file", and opens it in one tap. The mood shifts from a list of rows to a desk of case folders under the lamp, without slowing the open flow.
- Product truth: the open flow is idempotent and sets the Lead's seat cookie (`registerLead`, `credentials: 'include'`); the page must not change that sequence.

## 3. Direction (inside the established noir world)
- **No new world, no new colour.** Folder = `--c-surface` body with 1px `--c-raised` border and a `--c-raised` mono tab (same device as the sign-in dossier). Cover frame = `--c-text` with `--shadow-lift` (a lifted desk object), tilted -2deg, with a brass pin (`--c-brass`). Tilt, pin and lift live only on the cover; the folder itself stays flat and level.
- **Thesis:** a case file on the desk. Tab says "Caso Nº 001", the cover is pinned to the folder, the meta reads like a form field list (mono label + value on dashed rules).
- **Header block:** red rule, big uppercase title, a lede that explains what happens on open, and a right-aligned brass counter ("01" / "Expediente en el archivo") that doubles as the count.
- **Motion budget:** none new. No animation; the static tilt needs no reduced-motion handling.

## 4. Scope and boundaries
- **Build:** `CaseList` markup (`CaseCard`, masthead with counter), `.case*` / `.cases` / `.lead-page` styles in `lead.css`, `cases.*` copy in `es.ts`, tests and screenshots.
- **Untouched:** open mutation and seat saving, `StatusPanel` loading/empty/error, `LeadLayout`, Desk, other surfaces, `docs/mockups/`.
- **Anti-goals:** no "Estado" row or any invented status (no API field); no new colour tokens; no tilt or paper fill on panels; no second yellow button (only a sole case gets the primary).

## 5. States and ranges
- **Cases:** 1 typical, 2 to 6 plausible. Tab number and counter are zero-padded list position and count (`01`..`99`); the counter label is singular for 1, plural otherwise.
- **Per card:** cover loaded / cover failed (title + "Sin portada" fallback inside the polaroid frame) / opening (button "Abriendo…", all buttons disabled) / open failed (`.notice` on the tapped card). Long titles wrap (`overflow-wrap`).
- **Page:** loading, empty, error unchanged.

## 6. Interaction and layout
- **Desktop (>= 760px):** content column up to 64rem. Folder is a three-column grid: cover 11rem | title + meta | button. Header: title/lede left, counter right.
- **Phone:** folder is cover 6.5rem | title + meta, with the button full width below. Whole folder remains the hit area (`.btn::after` overlay); the visible button stays 44px.
- **Header:** `AppHeader` aligned to the same content column as the page; brand stays plain text on `/lead`.
- **Focus:** the existing 3px brass ring stays on the button; the overlay is `::after` only and draws nothing.

## 7. Constraints and open decisions
- Spanish only (`es.ts`), informal "tú". Dark only. Body >= 16px, nothing under 12px (the mono tab is `--fs-xs`, 13px). Tap targets >= 44px.
- Reuse tokens only; add felt/sheet colours only if nothing matches (nothing needed: surface/raised/text cover them).
- No open decisions. Follow-ups outside this change: backend `investigationStatus`, `cargando-v2`.
