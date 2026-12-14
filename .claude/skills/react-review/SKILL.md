---
name: react-review
description: Review React/TypeScript code in this project (a client-side Vite + React 19 SPA) against the Vercel React best-practices rules plus project conventions, and report P0-P3 findings. Use on changed React code before calling UI work done, as the review step of /implement, or standalone on a diff or path.
argument-hint: "[path or git ref — optional; defaults to the diff against main]"
---

Review React code for performance and correctness problems. This skill reviews and reports. It fixes only when the caller (for example `/implement`) says to.

## Scope
1. Target: `$ARGUMENTS` if given (a path, or a git ref to diff against). Otherwise the changed files in `git diff main...HEAD` plus uncommitted changes, limited to `src/**/*.{ts,tsx}`.
2. If the target is empty, say so and stop. Do not review the whole repo unless asked.

## Rules source
Read `.claude/skills/vercel-react-best-practices/SKILL.md`, then the individual files in its `rules/` folder that match the code under review. This app is a client-side Vite SPA, so apply only these rule groups:

| Apply | Skip |
|---|---|
| `async-*` (waterfalls) | `server-*` (server components, actions, caching) |
| `bundle-*` | `rendering-hydration-*` (no SSR here) |
| `client-*` | `async-api-routes`, anything Next.js-specific |
| `rerender-*` | |
| `rendering-*` (except hydration) | |
| `js-*`, `advanced-*` | |

If a rule only makes sense with Next.js or SSR, skip it silently. Do not report a skipped rule as a finding.

## Project checks (in addition to the Vercel rules)
- React 19: no needless `useMemo`/`useCallback`/`memo` where the code is simple and nothing measured justifies them; no effects for derived state; refs and `use` used as React 19 intends.
- Data fetching: no request waterfalls in components; independent requests run in parallel; loading and error states handled.
- Routes and heavy views are lazy-loaded where it cuts the initial bundle.
- Noir theme: any UI touched must still follow `docs/noir-theme.md` (tokens, no hard-coded colors).
- TV remote (changes under `src/display/`, their styles, or shared components the Display renders): check the diff against `docs/tv-remote.md` and report each broken rule at the severity in its table, with the rule id (`tv-R1`). A new or moved control, screen, overlay or dialog with no case in `e2e/tv-remote.spec.ts`, or a new `fixme`/`skip` there, is P1.
- Tests: new logic has tests, and `npm run test:coverage` still meets the gate (90% lines/statements, 85% branches).

## Precedence
- Visual and design conflicts: `docs/noir-theme.md` and `impeccable` win. If a finding would break a noir token or component rule, do not apply it. Record it under "Skipped conflicts" with the reason.
- Code, performance and React conflicts: this review wins.
- TV remote rules (`docs/tv-remote.md`) are never skipped for a visual preference: fix the look within the rule.
- Coverage and tests: `npm run test:coverage` decides.

## Output
Rank findings by severity:
- **P0**: causes a bug, a crash or a user-visible stall (render loops, request waterfalls on a critical path, stale closures).
- **P1**: significant, measurable cost (large avoidable bundle, re-renders of large trees, uncleaned listeners).
- **P2**: real but modest (missed lazy load, avoidable derived-state effect, inline component definitions).
- **P3**: micro-optimizations and style.

For each finding give: `file:line`, the rule id (for example `rerender-no-inline-components`), what is wrong, and the concrete fix. Do not invent findings to fill a list. If the code is clean, say so. End with a count per severity and a "Skipped conflicts" list.
