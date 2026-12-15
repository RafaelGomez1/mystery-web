# Design brief: invite copy button copies the join link

Source: `docs/plan.md`. Mode: Operate (Lead, phone and laptop). Established noir world; no visual change.
- Job: the Lead sends the invite to remote detectives; a pasted link opens straight into joining, unlike a bare code.
- Outcome: tap copy, paste anywhere, the link opens `/join` with the code.
- Scope: `InvitePanel.tsx` (copy handler, copied state, manual fallback), `es.ts` (copy, copied, codeLabel), tests. Untouched: layout, QR, dialog, `/join`.
- States: clipboard ok (check icon + live "Enlace copiado"), clipboard denied (selected readonly input with the link), expired (no copy button).
