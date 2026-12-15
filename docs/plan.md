# Plan: the wall phone closes on `3` the way it opens

Agreed on 2026-12-15 through `/impeccable shape`. Previous plan archived at `docs/plan-invite-copy-link.md`. No new visual design: behaviour and motion only.

## Decisions
1. On the Display wall, `3` (key and the `3` circle) toggles the phone: docked rises, raised lowers. Compact (phone-sized) layouts are unchanged.
2. `3` does nothing during a live call, a takeover, an open dialog or a focused text field. `P` never closes.
3. Lowering mirrors the rise: same transform curve and duration, scrim fading with it. The phone keeps the screen it was on (and any banner) until it is down; only then it resets to the lock screen.
4. Every put-away path shares it: `3`, the put-away circle, a tap on the dimmed column, the idle return. Pressing `3` mid-motion reverses smoothly. A new event while lowering cancels the lowering.
5. Reduced motion: no travel, the reset is immediate.
6. Done: lint, build, coverage gate, `e2e/tv-remote.spec.ts` case (raise and lower with `3`); `docs/tv-remote.md` updated.
