---
name: implement
description: Implement a plan agreed via /grill-me, running the project's design skills in a fixed order (ui-ux-pro-max, frontend-design, impeccable, web-design-guidelines, webapp-testing) and testing on phone, tablet, desktop and TV viewports.
disable-model-invocation: true
argument-hint: "[path to plan file — optional; defaults to the grilled plan in this conversation]"
---

Implement the plan end to end. Work autonomously and do not stop at a mockup or prototype. Do not say "done" until Step 6 passes.

## Step 0 — Get and freeze the plan
1. Use `$ARGUMENTS` as the plan file if given. Otherwise use the plan settled in this conversation by `grilling`.
2. If neither exists, or the grilling session never reached a shared understanding, stop and tell the user to run `/grill-me` first. Do not invent a plan.
3. Save the plan to `docs/plan.md` (overwrite only after reading what is there). Extract: product tone, pages/features, stack, sample-data needs, and any constraints. This is the brief every later step is checked against.
4. Start a task list with one item per step below. State in two lines what you will build and how you will verify it.

## Steps — run in this exact order, do not skip or reorder

**Step 1 — Design system (`ui-ux-pro-max` skill).** Invoke it and generate a complete design system for this product (colors, type scale, spacing, radii, components, motion, light and dark). Save it in the project (e.g. `docs/design-system.md` plus tokens in the app's theme/CSS). Small text and numbers must stay readable: body text at least 16px, nothing under 12px.

**Step 2 — Design plan and build (`frontend-design` skill).** Invoke it and write a design plan that works within the Step 1 system. Check the plan against the brief from Step 0, listing any gap and fixing it. Then build every page with it, using the stack named in the plan (install it if it is missing). Use realistic sample data so every screen looks populated. Every page must be fully responsive. Run `npm run lint` and `npm run build` until clean.

**Step 3 — Critique and polish (`impeccable` skill).** Invoke the `impeccable` skill with `critique`, fix everything it finds, then invoke it with `polish`. Re-run lint and build.

**Step 4 — Guidelines review (`web-design-guidelines` skill).** Invoke it, review every page, and fix all high and medium severity issues. List any low issues left unfixed in the final report.

**Step 5 — Multi-device testing (`webapp-testing` skill).** Start the dev server with the skill's `scripts/with_server.py` helper. For every page and every viewport in the matrix below, take a screenshot (save under `docs/screenshots/<viewport>/`), look at it, and run the programmatic checks. Fix every layout problem, then re-screenshot to confirm each fix. Loop until a full pass finds nothing.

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
- TV: text is comfortably large for viewing from a distance, and every interactive element is reachable with the keyboard (Tab and arrow keys) with a clearly visible focus ring, because TVs are driven by a remote.
- Test dark mode and light mode if the plan includes both.

**Step 6 — Final verification.** Run `npm run lint` and `npm run build` and read the output. Walk each user flow in the plan in the browser (click through it, not just load it). Check the browser console for errors.

## Final report
Say plainly what passed and what did not. Include: steps completed, viewports tested, issues fixed per step, remaining low-severity issues, and anything you could not verify. A failure stated plainly beats a false success.
