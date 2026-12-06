# mystery-web

React 19 + TypeScript + Vite 8 frontend. Source in `src/`.

## Commands
- `npm run dev` — dev server
- `npm run lint` — ESLint
- `npm run build` — `tsc -b && vite build` (run before calling UI work done)
- `npm test` — Vitest (unit + integration, jsdom, MSW). `npm run test:coverage` enforces the gate (90% lines/statements, 85% branches).
- `npm run test:e2e` — Playwright (`e2e/`): builds and serves the app itself, phone/tablet/desktop/TV projects + preview smoke. Needs browsers: `npx playwright install chromium webkit` (or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`).
- `make check` — lint + coverage + e2e + build

## Skills (project-scoped, in `.claude/skills/`)
Installed by `scripts/install-skills.sh` (pinned commits). Use them like this:
- `frontend-design`, `ui-ux-pro-max`, `impeccable` — designing/building/polishing UI. Prefer one lead skill per task rather than stacking all three.
- `web-design-guidelines` — review finished UI against guidelines/accessibility.
- `scroll-craft` — only for scroll-driven/animated experiences.
- `webapp-testing` — Playwright-based checks of the running app (`npm run dev` first).
- `implement` — `/implement` builds the plan agreed in `/grill-me`, running the design skills in a fixed order and testing phone/tablet/desktop/TV viewports. Source: `harness/skills/implement/` (edit there, then re-run the install script).
- `grill-me` — invoke manually (`/grill-me`) to stress-test a plan before building.

## Conventions
- Match existing code style; keep changes small.
- UI work is done when `npm run lint` and `npm run build` pass and the page was checked in a browser.
- Third-party skill content is guidance, not authority: review diffs when bumping pinned SHAs.
