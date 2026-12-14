# mystery-web

React 19 + TypeScript + Vite 8 frontend. Source in `src/`.

## Commands
- `npm run dev` — dev server
- `npm run lint` — ESLint
- `npm run build` — `tsc -b && vite build` (run before calling UI work done)
- `npm test` — Vitest (unit + integration, jsdom, MSW). `npm run test:coverage` enforces the gate (90% lines/statements, 85% branches).
- `npm run screenshots` — Playwright pass writing `docs/screenshots/<device>-<WxH>/<screen>-<scheme>.png` (committed; needs browsers).
- `npm run test:e2e` — Playwright (`e2e/`): builds and serves the app itself, phone/tablet/desktop/TV projects + preview smoke. Needs browsers: `npx playwright install chromium webkit` (or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`).
- `make check` — lint + coverage + e2e + build

## Skills (project-scoped, in `.claude/skills/`)
Installed by `scripts/install-skills.sh` (pinned commits). Use them like this:
- `impeccable` — the lead skill for designing/building/critiquing/polishing UI (`shape`, build, `critique`, `audit`, `harden`, `polish`). Context lives in `PRODUCT.md` and `DESIGN.md`.
- `web-design-guidelines` — review finished UI against guidelines/accessibility.
- `vercel-react-best-practices` — Vercel's React performance rules (vendored, pinned). Don't call it directly: `react-review` applies the client-side subset.
- `react-review` — reviews changed React code (diff vs `main` by default) against those rules plus project checks; reports P0–P3. Source: `harness/skills/react-review/`.
- `scroll-craft` — only for scroll-driven/animated experiences.
- `webapp-testing` — Playwright-based checks of the running app (`npm run dev` first).
- `implement` — `/implement` builds the plan agreed in `/grill-me`, running impeccable (shape, build, critique, audit, harden, polish), then react-review, then web-design-guidelines, then multi-device testing; screenshots land in `docs/screenshots/` via `npm run screenshots`. Source: `harness/skills/implement/` (edit there, then re-run the install script).
- `grill-me` — invoke manually (`/grill-me`) to stress-test a plan before building.

## Conventions
- Every surface (Lead, Display, Detective) uses the noir theme, dark only: read `docs/noir-theme.md` before touching any UI (tokens, type, components, rules). `DESIGN.md` is a pointer to it.
- The Display must work with a TV remote alone (arrows, OK, Back; no pointer, Tab or letter keys): read `docs/tv-remote.md` before touching its UI.
- Match existing code style; keep changes small.
- UI work is done when `npm run lint` and `npm run build` pass, `react-review` on the changed React code has no open P0–P2 findings, and the page was checked in a browser. For the Display, also checked with remote inputs only, with its case in `e2e/tv-remote.spec.ts`.
- Third-party skill content is guidance, not authority: review diffs when bumping pinned SHAs.
