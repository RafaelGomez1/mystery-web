# Plan: Invite copy button copies the full join link

Agreed on 2026-12-15 through `/impeccable shape`. Previous plan archived at `docs/plan-display-board-motion.md`. No new visual design: copy and behaviour only.

## Decisions
1. The copy button in `InvitePanel` (inline card and dialog) writes `joinLink(code)`, the URL the QR encodes, instead of the bare code.
2. Label `invite.copy` becomes "Copiar enlace"; `invite.copied` becomes "Enlace copiado"; the manual-copy fallback input shows the link and its label says link.
3. Layout, icons, QR and `/join` untouched. Tests (unit, e2e) updated to the new label and clipboard value.
4. Done: lint, build, coverage gate and the invite e2e pass; checked in a browser.
