# Plan: Detective surface moves to the noir theme (agreed in /grill-me)

Previous plans: `docs/plan-lead-redesign.md`, `docs/plan-display.md`, `docs/plan-detective.md`.

Goal: the Detective surface (`/join`, `/detective/:id`) uses the noir theme like Lead and Display. Noir becomes the single global theme.

## Decisions
1. Scope: Detective only, plus an audit for any other route still on legacy tokens (NotFound, Callback).
2. Dark only: remove the light scheme (`prefers-color-scheme: light`, `data-theme`).
3. Mechanism: noir tokens become the global `:root` defaults; the duplicated token blocks in `.lead` and `:root.is-wall` collapse into it. Surface component rules stay scoped.
4. Delete legacy tokens (`#e0b95f`, Special Elite, paper fills, soft shadows). `DESIGN.md` becomes a pointer to `docs/noir-theme.md`; update `CLAUDE.md` and docs that say Detective is legacy.
5. Flat noir panels and cards. Polaroids and post-its stay Display-only.
6. Accuse is the single yellow action on the case view; red only for wrong/rejected states.
7. Restyle only: keep behaviour, markup and copy; small layout fixes only where noir rules require (tap targets, 16px text, no pills).
8. `DetectiveJoin` follows the Display join pattern (mono label, League Gothic title, one yellow button), keeping input logic and tests.
9. Detective background is flat `--c-desk`; no gradient or backdrop.
10. Collapse per-surface overrides in shared components; `RouteFallback` always renders the noir panel.

## Done means
`npm run lint`, `npm run build`, `npm run test:coverage`, `npm run test:e2e` pass; `npm run screenshots` regenerated and committed (dark only now); checked in browser. Branch `feat/detective-noir` off main.
