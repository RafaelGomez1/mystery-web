# Design brief: the wall phone closes on `3` the way it opens

Source: `docs/plan.md`. Mode: Operate (shared TV, remote only). Established noir world; no new visuals.

- **Job:** one key for the phone in both directions. Today `3` only picks it up; putting it away takes Back or the put-away circle.
- **Behaviour:** `3` toggles (key and circle). Ignored during a live call, a takeover, an open dialog, a text field. Compact layout untouched.
- **Motion:** the descent is the rise reversed: same curve and duration, the dim scrim fades with it, the tilt returns to the docked angle. The screen (and banner) stay until the phone is down, then reset to lock. The `3` circle rides on the phone's corner and is back when it settles.
- **States:** `3` mid-motion reverses without a jump; an arriving event cancels the lowering; reduced motion resets at once; the idle return uses the same path; focus goes back to the view tabs when it lies down.
- **Anti-goals:** no new control, no new history entry, no change to stages, sound or the other views.
- **Proof:** unit tests, a case in `e2e/tv-remote.spec.ts` with remote inputs only, `docs/tv-remote.md` updated.
