# Plan: Lead entry flow fixes from the 2026-12-08 critique (sign-in + case list)

Source: `/impeccable critique` of `src/pages/CaseList.tsx` (26/40), snapshot in `.impeccable/critique/2026-12-08T20-51-38Z__src-pages-caselist-tsx.md`. Previous plan (Detective noir) archived at `docs/plan-detective-noir.md`.

## Decisions
1. Scope: all 16 findings, except F1 (case status stamp + "Continuar"): blocked, `CaseSummaryResponse` has no status and the API has no list-investigations endpoint. Listed in the report as blocked on a backend field. No fake or local-only status.
2. Restyle and small structural fixes only. Noir theme rules in `docs/noir-theme.md` apply: dark only, flat, no pills, 16px body, nothing under 12px, tap target 44px.
3. F2 whole case row is the hit target (stretched button, visible button kept). F3 phone cover 5.5rem. F4 shorter lede. F5 disabled/busy Google button keeps its white fill. F6 desktop rows aligned. F7 sign-in header shares the content edge. F8 "o" divider between the two sign-in paths. F9 dossier tab "Expediente cerrado". F10 brand is plain text on `/lead`. F11 missing-cover fallback shows the case title. F12 stripes on sign-in only. F13 open failure shown on the tapped card. F14 one-line explainer on sign-in. F15 "Archivo central" `aria-hidden`. F16 more room between name and sign-out.

## Done means
`npm run lint`, `npm run build`, `npm run test:coverage` pass; `react-review` no open P0-P2; `web-design-guidelines` high/medium fixed; `npm run screenshots` regenerated; checked in browser.
