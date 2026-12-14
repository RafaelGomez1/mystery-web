---
name: implement
description: Implement a plan agreed via /grill-me, led by the impeccable skill (shape, build, critique, audit, harden, polish), then react-review, web-design-guidelines review and multi-device testing on phone, tablet, desktop and TV viewports with screenshots saved to docs/screenshots/.
disable-model-invocation: true
argument-hint: "[path to plan file — optional; defaults to the grilled plan in this conversation]"
---

Implement the plan end to end. Work autonomously and do not stop at a mockup or prototype. Do not say "done" until Step 8 passes.

## Step 0 — Get and freeze the plan
1. Use `$ARGUMENTS` as the plan file if given. Otherwise use the plan settled in this conversation by `grilling`.
2. If neither exists, or the grilling session never reached a shared understanding, stop and tell the user to run `/grill-me` first. Do not invent a plan.
3. Save the plan to `docs/plan.md` (overwrite only after reading what is there). Extract: product tone, pages/features, stack, sample-data needs, and any constraints. This is the brief every later step is checked against.
4. Make sure impeccable has its context: if `PRODUCT.md` or `DESIGN.md` is missing at the repo root, run `impeccable` `init` / `document` first, seeded from the plan. If they exist, read them and keep them current instead of replacing them.
5. Start a task list with one item per step below. State in two lines what you will build and how you will verify it.

## Steps — run in this exact order, do not skip or reorder

**Step 1 — Design brief (`impeccable` skill, `shape`).** Invoke `impeccable` with `shape`. Give it the whole plan from Step 0 as its discovery answers (product, audience, tone, pages, states, data ranges, constraints). Ask the user only if a material gap remains that the plan does not answer. Because the plan was already agreed, confirm the brief against the plan yourself and carry on; do not wait for a second sign-off. Save the brief to `docs/design-brief.md`. Record the design system (colors, type scale, spacing, radii, components, motion, light and dark) in `DESIGN.md` and in the app's theme/CSS tokens. Small text must stay readable: body at least 16px, nothing under 12px.

**Step 2 — Build (`impeccable` skill).** Invoke `impeccable` with no sub-command and point it at `docs/design-brief.md`, so it follows its new-work build playbook (do not use the deprecated `craft` command). Check the brief against the Step 0 plan, list any gap and fix it. Before writing code, read `.claude/skills/react-review/SKILL.md` and the rule groups it applies from `vercel-react-best-practices` (client-side rules only), and write code that already follows them: no request waterfalls, lazy-load heavy routes, no inline component definitions, no effects for derived state. If the plan touches the Display, read `docs/tv-remote.md` first and build to it. Build every page using the stack named in the plan (install it if missing). Use realistic sample data so every screen looks populated. Every page must be fully responsive. Run `npm run lint` and `npm run build` until clean.

**Step 3 — Critique, audit, harden (`impeccable` skill).** Run these in order, fixing as you go:
1. `critique`: fix every finding, P0 to P2.
2. `audit`: fix every finding, P0 to P2.
3. `harden`: fix every finding, P0 to P2.
Re-run `npm run lint` and `npm run build` after each fix batch. At the end, run `audit` once more and confirm no P0 or P1 remains. List any P3 or deliberately skipped findings, with the reason, for the final report.

**Step 4 — Polish (`impeccable` skill, `polish`).** Invoke `impeccable` with `polish` and apply it. Re-run lint and build.

**Step 5 — React review (`react-review` skill).** Run it after Polish, because polish edits code. Invoke `react-review` on the diff against `main`. Fix every P0, P1 and P2 finding, except where it conflicts with `docs/noir-theme.md` or impeccable: those stay as they are and go in the report under "Skipped conflicts". Re-run `npm run lint`, `npm run build` and `npm run test:coverage` after the fixes, then re-run `react-review` once and confirm no P0 or P1 remains. List P3 findings left unfixed in the final report.

**Step 6 — Guidelines review (`web-design-guidelines` skill).** Invoke it, review every page, and fix all high and medium severity issues. List any low issues left unfixed in the final report.

**Step 7 — Multi-device testing (`webapp-testing` skill + the screenshot spec).** Two parts.

*Screenshots (mandatory, saved to the repo).* Run `npm run screenshots`. It runs `e2e/screenshots.spec.ts`, which writes `docs/screenshots/<device>-<WxH>/<screen>-<dark|light>.png` for every screen, every viewport in the matrix below and both color schemes, and ends with a test that fails unless the folder holds exactly that set. TV shots are viewport-sized, the rest full page. Files are overwritten in place and committed. When you add or rename a page, add it to `SCREENS` in the spec. Then actually open the screenshots (a representative set per device at minimum, every one for any screen you changed) and look at them. If the command cannot run, say so in the report; never claim screenshots exist unless `ls docs/screenshots` shows them.

*Checks.* Use the `webapp-testing` skill (its `scripts/with_server.py` helper) or the existing layout-audit e2e (`npm run test:e2e`) for the programmatic checks below. Fix every layout problem, then re-run `npm run screenshots` so the saved images show the fixed state. Loop until a full pass finds nothing.

| Device | Viewports (w×h) |
|---|---|
| Phone | 360×800, 390×844, 430×932 |
| Tablet | 768×1024 (portrait), 1024×768 (landscape) |
| Desktop | 1280×800, 1440×900 |
| TV | 1920×1080, 3840×2160 |

Checks at every viewport:
- No horizontal scroll: `document.documentElement.scrollWidth <= window.innerWidth`.
- No clipped, overlapping or truncated text; no overflowing cards, charts or grids.
- Smallest rendered font is at least 12px; body at least 16px.
- Phone and tablet: tap targets at least 44×44px.
- Desktop and TV: content does not stretch edge to edge. Use a max width, and the layout scales sensibly at 3840 wide.
- TV: text is comfortably large for viewing from a distance. For the Display, walk every screen, overlay and dialog with a remote's inputs only (arrows, Enter, Back; never Tab, click or letter keys) against `docs/tv-remote.md`, and add or update its case in `e2e/tv-remote.spec.ts`. A broken P0 or P1 rule blocks "done".
- Test dark mode and light mode if the plan includes both.

**Step 8 — Final verification.** Run `npm run lint` and `npm run build` and read the output. Walk each user flow in the plan in the browser (click through it, not just load it). Check the browser console for errors.

## Final report
Say plainly what passed and what did not. Include: steps completed, viewports tested, number of screenshots saved in `docs/screenshots/`, issues fixed per step, remaining low-severity issues (including unfixed `react-review` P3 findings and any skipped noir conflicts), and anything you could not verify. A failure stated plainly beats a false success.
