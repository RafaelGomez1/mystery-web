# Plan: evidence and lead fixes (agreed in /grill-me)

The previous Display "desk" plan is kept in `docs/plan-display-desk.md`.

## Settled
- **Lead board / accusation:** no code change. The board block was a stale token in the tab (create, edit, remove work after reload; the token carries the board and solve permissions). The accusation panel stays final-stage only, with no hint on earlier stages.
- **Evidence viewer:** clicking outside closes `EvidenceViewer` (Lead, Display, Detective share it). Close button and Esc keep working. `ConfirmDialog` stays explicit-only.
- **Evidence panels (Lead, Detective, Display):** no "show earlier stages" toggle. Every unlocked evidence is always visible, grouped under "Etapa N" headings, current stage first ("(actual)"), earlier stages descending.
- **Display:** the evidence panel scrolls manually (no auto-scroll), normal card size, thin visible scrollbar, keyboard focusable. Scrolling resets the idle-return timer; other idle behaviour unchanged.
- **Tests:** backdrop close, grouped layout, current-stage-empty heading; screenshots with `npm run screenshots`; `make check` is the done bar.
