# Plan: `/lead` case list becomes the casos-v2 mockup

Source: `docs/mockups/lead/casos-v2.html` + `dossier.css` (static review artifact, not edited). Agreed in /grill-me on 2026-12-08. Previous plan archived at `docs/plan-lead-entry-critique.md`.

## Decisions
1. **Scope:** only `src/pages/CaseList.tsx` (`/lead` index) and its styles/copy/tests. Desk, `LeadLayout`, other surfaces untouched. Branch `feat/lead-casos-v2`, one focused commit, no push or PR.
2. **Folder rows:** each case is a folder row: mono tab "Caso Nº 00N" (zero-padded list position), tilted (-2deg) pinned cover with a polaroid-style border (real `<img>` + existing `onError` fallback restyled), title, dashed-rule meta block with only "Comprado". Button is the third grid column on desktop, full width below the folder on mobile.
3. **"Estado" row dropped.** `CaseSummaryResponse` has no investigation status and the API has no list-investigations endpoint. Backend `investigationStatus` is a follow-up. No fake or local-only status.
4. **Header block:** red rule, `.display` title, longer lede ("Elige un caso para abrir su expediente. Si ya tienes una investigación en marcha, continuarás donde la dejaste."), and a right-aligned zero-padded counter of cases with the label "Expediente(s) en el archivo" (pluralised).
5. **`AppHeader`** keeps its component, accessible sign-out `IconButton` and behaviour; only border/padding aligned with the mockup bar.
6. **Click target:** whole folder stays the hit area (`.btn::after` overlay) and the failed-open `.notice` stays. The open flow is untouched: `createInvestigation` -> `registerLead` (`credentials: 'include'`, sets the `part-<id>-lead` cookie) -> `seatStore.save` -> navigate to `/lead/:id`. A sole case keeps the primary (yellow) button; with several, every button is secondary (noir rule).
7. **Loading / empty / error** `StatusPanel` states unchanged, inside the same `CaseRoom` backdrop. `cargando-v2` is a separate task.
8. **Tokens:** port into `src/styles/lead.css` with the app's real tokens (`--c-surface`, `--c-raised`, `--c-text`, `--font-*`, `--s-*`); no new colour tokens unless nothing matches. `docs/mockups/` is not edited. Only locale is `src/i18n/es.ts`.
9. **Noir rules still apply** (`docs/noir-theme.md`): dark only, flat panels, one yellow action, 16px body, nothing under 12px, 44px tap targets, tilt only on desk objects (cover, pin), `prefers-reduced-motion` respected.

## Done means
`npm run lint`, `npm run build`, `npm run test:coverage` (90/85) pass; `react-review` no open P0-P2; `web-design-guidelines` high/medium fixed; `CaseList.test.tsx` and case-list e2e specs updated (seatStore assertions kept); `npm run screenshots` regenerated for all devices; checked in a browser.

## Out of scope (follow-ups)
Backend `investigationStatus` on the case list; `cargando-v2`; the stale "retries three times" comment in `e2e/cross-cutting.spec.ts:9`.
