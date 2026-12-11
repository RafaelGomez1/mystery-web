# Design brief: Catálogo and case detail (Lead)

Status: **implemented** (mockups approved 2026-12-11). Visual authority: `docs/noir-theme.md` (established world, no new one). Previous brief for the case list: `docs/design-brief-lead-casos-v2.md`.

## 1. Job and audience
- **Who:** the signed-in Lead (Auth0), phone first, then laptop, then tablet; usually days before a game night, planning for a known group ("we're 5, we have a Saturday evening").
- **Surfaces and modes:**
  - `Mis casos` (`/lead`, today's "Tus casos"): **Operate**. Unchanged job: open a case you own.
  - `Catálogo` (`/lead/catalogo`): **Persuade**. Browse the live cases and shortlist the one that fits the group.
  - `Ficha del caso` (`/lead/catalogo/:caseReference`): **Persuade**. Decide and buy, or open it if you already own it.

## 2. Outcome and proof
- **Primary action:** pick a case that fits the group and buy it; success is landing back on a case you can open in one tap.
- **What decides it:** synopsis, cover, genre, and the three practical fits: players (min–max), duration, difficulty. These must be visible on the catalogue card too, so comparison happens on the shelf, not by opening every ficha.
- **Product truth:** a case is played by a whole room (Lead + Display + Detective phones). The ficha may say so in one line ("Se juega con una pantalla compartida y los móviles de tu grupo"); no invented reviews, ratings, quotes or "más vendido" claims (PRODUCT.md: none recorded).

## 3. Direction (inside the noir world)
- **Thesis:** *the archive of unopened cases.* Mis casos is your desk; the Catálogo is the cabinet of cases nobody has opened yet. Same folder vocabulary, so owned and unowned cases read as the same object in two states.
- **Catálogo:** a shelf (grid) of case folders. Each folder: the cover as the one desk object (tilted, pinned, as in Mis casos), title in League Gothic, genre as a mono tab, then a typed fact row `3–6 jugadores · ~2 h · Difícil`, and the price on a filing-label strip. An owned case shows "En tu archivo" instead of the price and opens its ficha with "Abrir expediente" as the action.
- **Ficha:** the opened dossier. Large cover (desk object) beside the masthead (red rule, title, genre tab); synopsis as the typed sheet (`--c-sheet`-style reading, max ~65ch); the facts as a filing label `<dl>` (Jugadores / Duración / Dificultad / Género / Referencia); one purchase block with the price and the single yellow "Comprar". On phone the purchase block is a sticky bar at the foot.
- **Focal moment:** after a successful purchase, a brass "ARCHIVADO" stamp lands on the cover (the existing stamp vocabulary, once, ~600ms; reduced motion: it appears), and the yellow action becomes "Abrir expediente". No other new motion.
- **Navigation:** `AppHeader` gains two sections, `Mis casos` and `Catálogo` (current one marked with the 3px brass rule used by the Detective tab bar). On phone (< 760px) they move to a bottom tab bar (icon + label, active tab in brass with the 3px top rule), the same device as the desk and Detective tab bars; the header keeps only the brand and logout. The ficha has no tab bar: its "← Catálogo" back link is the way out, and its sticky purchase bar takes the foot of the screen.

## 4. Scope and boundaries
- **Build:** header navigation; `Catálogo` page; `Ficha` page; purchase confirm dialog and success state; empty-catalogue CTA on Mis casos ("Todavía no tienes casos" → "Ver el catálogo"); `catalogue.*` copy in `es.ts`; preview fixtures with the new fields; tests; screenshots.
- **Purchase (stubbed checkout):** "Comprar" opens the noir confirm dialog: title, price, "Comprar por 14,99 €" / "Cancelar" → calls `POST /v1/api/cases { caseReference }` (free copy today). Built so a payment step can slot in between confirm and copy later.
- **Untouched:** open flow (`createInvestigation` → `registerLead` → seat), Desk, Display, Detective, Mis casos folder design (only gains a "Ver ficha" link and the header nav).
- **Anti-goals:** no shop-generic look (no product-card grid with star ratings, badges, "Add to cart" chrome, carousels); no cart (one case at a time); no search or filters (fewer than ~12 cases); no fake scarcity or discount; the culprit, solutions or character twists never appear in the ficha.

## 5. States and ranges
- **Catalogue size:** 1–12 cases; 0 is possible (empty: "El archivo está vacío por ahora"). All owned is possible: every card reads "En tu archivo".
- **Card/ficha content:** title 10–60 chars (wraps); synopsis 300–1,200 chars (long ones get "Leer más" on phone only); cover missing → "Sin portada" fallback already used in Mis casos; players can be a single number ("4 jugadores") or a range; duration in minutes, shown rounded ("~90 min", "~2 h").
- **Price:** `Intl.NumberFormat('es-ES', { style: 'currency', currency })` from `amountMinor`.
- **Purchase:** idle → confirming (dialog) → buying ("Comprando…", buttons disabled) → success (stamp, "Abrir expediente") | already owned (`200`: same success, no stamp) | no longer available (`404`: notice, back to Catálogo) | error (notice, retry).
- **Ficha of an owned case that left the catalogue** (deleted/draft): fall back to what `/v1/api/cases` has (cover, title, purchase date) with "Abrir expediente"; no price.
- **Page states:** loading uses the fingerprint loader ("Buscando en el archivo…"); error and empty use `StatusPanel`.

## 6. Interaction and layout
- **Catálogo:** phone: one column, folder = cover 6.5rem | title, genre, facts, price. Laptop (≥ 760px): 2 columns (3 shrinks the covers below readable size). The whole folder is the hit area to the ficha (same `::after` overlay as Mis casos); no buy button on the card (buying happens on the ficha, after reading).
- **Ficha:** phone: cover centred at the top, masthead, facts label, synopsis, sticky purchase bar. Laptop: two columns, cover + facts left (sticky), masthead + synopsis + purchase right. Back link "← Catálogo" above the masthead.
- **Mis casos:** each folder keeps "Abrir expediente" as its primary; adds a quiet "Ver ficha" text link.
- **Focus and a11y:** existing 3px brass ring; one `<h1>` per page; the facts are a `<dl>`; the stamp is `aria-hidden`, success is announced by a `role="status"` line ("Caso añadido a tu archivo"). Tap targets ≥ 44px.

## 7. Constraints and open decisions
- Spanish only (`es.ts`, informal "tú"), dark only, existing tokens only.
- **Backend additions needed** (today the catalogue returns only `id`, `caseReference`, `title`, `price`):
  1. `CatalogueCaseSummaryResponse` + `coverUrl`, `genre`, `players {min,max}`, `durationMinutes`, `difficulty`.
  2. `GET /v1/api/catalogue/cases/{caseReference}` (detail) with the summary fields + `synopsis`. Today the only `{catalogueCaseId}` route is DELETE, keyed by UUID, not the public reference.
  3. The genre and difficulty value sets (enum vs free text) must be decided by the backend; the UI will show them as given.
  Until they ship, the UI reads them as optional and the preview fixtures carry them.
- **Decisions the builder must not invent:** the difficulty scale labels (e.g. Fácil / Media / Difícil), the genre list, whether `POST /v1/api/cases` needs its own scope (none of the listed scopes covers it; hide/disable "Comprar" if one is added), and the real payment provider.
- **Routes:** `/lead/catalogo` must be declared before `/lead/:investigationId` so the static path wins.
- **Mockups (awaiting approval):** `docs/mockups/lead/catalogo.html` (+ `#vacio`), `ficha.html` (`#confirmar`, `#comprando`, `#archivado`, `#propio`, `#error`), `mis-casos.html` (+ `#vacio`); shared `catalogo.css`, `catalogo-covers.js` (placeholder covers and copy are invented for review only). Checked at 375×812 and 1280×720.
- **Ficha on phone:** masthead first, then a smaller cover and the facts as a 2-column label, then the synopsis clamped to its first paragraph with "Leer más".
