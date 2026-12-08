# React review baseline

- Date: 2026-12-08
- Scope: all of `src/` (`*.ts`, `*.tsx`), excluding test files, `src/test/`, and the generated `src/api/schema.d.ts`. Report only: no source file was changed.
- Method: `harness/skills/react-review/SKILL.md` (scope overridden to the whole of `src/`). Rule groups applied: `async-*`, `bundle-*`, `client-*`, `rerender-*`, `rendering-*` (not hydration), `js-*`, `advanced-*`. Skipped: `server-*`, `rendering-hydration-*`, `async-api-routes`. Project checks applied: React 19, data fetching, lazy routes, noir theme (`docs/noir-theme.md`).
- Rules source: Vercel `react-best-practices` at SHA `5a37a6329fbad3666c3207392a6a7c0110e92efb` (pinned clone, `SKILL.md` and `rules/*.md`).
- Not run in this pass: `npm run test:coverage` (the coverage gate), the build, and a browser check. The bundle claim in P2-1 rests on the source plus the existing `dist/` output, which I did not rebuild.

## Counts

| Severity | Count |
|---|---|
| P0 | 0 |
| P1 | 0 |
| P2 | 7 |
| P3 | 11 |
| Total | 18 |

No render loops, stale-closure crashes, uncleaned listeners or critical-path waterfalls were found. All routes are already lazy (`src/App.tsx:14-21`), every `addEventListener` on `window` or `document` has a matching removal, and the Display queries run in parallel.

## P0

None.

## P1

None.

## P2

### P2-1 Preview fixtures and the preview API ship in the production bundle
- Where: `src/api/client.ts:2-16` and `:150-181`, `src/live/useInvestigationStream.ts:5`
- Rule: `bundle-conditional` (also `bundle-dynamic-imports`)
- Problem: `api/client.ts` statically imports about 280 lines of sample data from `preview/fixtures.ts` and builds `previewApi`. It picks between `previewApi` and `realApi` at runtime with `config.previewMock ? previewApi : realApi`. `config.previewMock` is a property on an object, so the bundler cannot drop the dead branch. `useInvestigationStream` also imports `previewBus` from the same file. The existing `dist/assets/index-*.js` main chunk contains the fixture strings (for example "ÚLTIMO").
- Fix: Make the preview path a build-time constant, for example `import.meta.env.VITE_PREVIEW_MOCK === 'true' && import.meta.env.MODE !== 'production'` inline at the use site. Or load `previewApi` and `previewBus` with `await import('../preview/...')` only when preview is on. Check that the fixtures disappear from the production chunk.

### P2-2 Lead desk and Detective case view start independent requests only after the state request returns
- Where: `src/pages/Desk.tsx:261-280` (EvidenceGallery gated on `stage`, Board gated on `state.data`), `src/detective/CaseView.tsx:16` and `:60` (EvidenceGallery rendered only once `stage` exists)
- Rule: `async-parallel` (also `async-dependencies`)
- Problem: `['evidences', id]` and `['board', id]` need only the investigation id. Their components mount only after `['investigation', id]` resolves, so both fetches wait for it. On the Detective case tab the evidence list is part of the first screen, so this adds one round trip to it. `Board` also takes `caseId` for the characters query, which genuinely depends on the state. The board query does not.
- Fix: Mount the panels or hooks earlier, or prefetch `evidences` and `board` with `queryClient.prefetchQuery` next to the state query in `useParams`-level code. Alternatively pass `currentStage` down later and fetch evidences unconditionally.

### P2-3 `qrcode` is bundled into the Desk chunk but only needed after an invite is issued
- Where: `src/components/InvitePanel.tsx:2` (static import), `:41-49` (the only use)
- Rule: `bundle-dynamic-imports`, `bundle-conditional`
- Problem: Every Lead who opens a desk downloads the QR library, though it is used only after "issue invite" succeeds and the link exists.
- Fix: Inside the effect, use `import('qrcode').then(({ default: QRCode }) => QRCode.toDataURL(...))`. The existing `cancelled` guard already covers the async gap.

### P2-4 Noir violation: hard-coded legacy brown in the QR colors
- Where: `src/components/InvitePanel.tsx:43` (`dark: '#2a2017'`, `light: '#f2e6cc'`)
- Rule: project check, noir theme (`docs/noir-theme.md` "Don't: hard-code hex values or the legacy brown")
- Problem: Both values are legacy paper-brown colors, not tokens. The code comment is right that a scanner needs a light quiet zone, so the fix is to change the values, not to drop the light background.
- Fix: Read the tokens at call time, for example `getComputedStyle(document.documentElement).getPropertyValue('--c-desk')` for dark and `--c-text` (`#d4d4d4`) for light. Check the contrast with a real scan.

### P2-5 Focused-card effect re-runs on every render of the Display desk
- Where: `src/display/Desk.tsx:296` (inline `onBack={() => setFocusId(null)}`) and `:338-348` (`useEffect` with `[onBack]`)
- Rule: `rerender-dependencies`, `advanced-event-handler-refs`
- Problem: `onBack` is a new function each render, so the effect re-binds the `window` keydown listener and calls `back.current?.focus()` again every time `Desk` re-renders (note staging ticks, stream state, phone signals). If the d-pad user moved focus to the phone while a card is open, the next render pulls focus back.
- Fix: Pass a stable callback (`useCallback(() => setFocusId(null), [])`), or keep `onBack` in a ref and use an effect with `[]`. Run the focus call only on mount.

### P2-6 EvidenceGallery refetches expired signed URLs only once for its lifetime, and never clears `broken`
- Where: `src/components/EvidenceGallery.tsx:86-87` (`broken`, `refetched`), `:95-103` (`onImageError`)
- Rule: project check, data fetching (error states), related to `client-swr-dedup`
- Problem: `refetched.current` is set to `true` on the first image error and never reset. The `broken` set is keyed by evidence id and never cleared when the refetch brings new signed URLs. Where the gallery stays mounted for hours (Lead desk panels are `display:none`, not unmounted, per `src/styles/lead.css:134`; the Detective case view on wide screens), the first expiry is recovered but the next one, up to 4 hours later, goes straight to the placeholder. Images that were marked broken stay marked after fresh URLs arrive.
- Fix: Reset `refetched.current` and clear `broken` when `evidences.dataUpdatedAt` changes (or key `broken` by URL). Optionally add a `refetchInterval` shorter than the 4-hour signing window, as `DisplayLive` and `DetectiveLive` do for characters (`SIGNED_URL_REFRESH_MS`).

### P2-7 State mirrored from derived data through effects
- Where: `src/display/Desk.tsx:167-174` (`setSlots(nextSlots)` in an effect, with `react-hooks/set-state-in-effect` disabled), `src/display/Notebook.tsx:59-61` (`setWanted(busyPage)` in an effect, same lint disable)
- Rule: `rerender-derived-state-no-effect`
- Problem: Each case renders once with stale state, then again after the effect sets state. In `Desk` the slot map is a pure function of the previous slots and the islands, so the extra render is avoidable.
- Fix: For `Desk`, compute the slots in render and keep the "remembered" map in a ref updated after commit, or use the "adjust state during render" pattern (compare previous input, set state in render). For `Notebook`, track `busyPage` in state during render in the same way. Both lint disables can then go.

## P3

### P3-1 `getTokens` awaits two things in sequence and always fetches the ID token
- Where: `src/auth/useLeadAuth.ts:43-48`; about 12 callers use only `.accessToken` (for example `src/api/hooks.ts:9`, `src/components/Board.tsx:37`, `src/components/StageActions.tsx:25`)
- Rule: `async-parallel`, `async-defer-await`
- Fix: Split into `getAccessToken()` and a separate `getIdToken()` used only by `registerUser` in `Session.tsx:33`. If both are needed, run them with `Promise.all`.

### P3-2 `seatStore` parses localStorage on every read, and every render of the live pages reads it
- Where: `src/seat/seatStore.ts:18-28`; called during render at `src/pages/Desk.tsx:41-42` (two parses), `src/display/DisplayLive.tsx:33`, `src/detective/DetectiveLive.tsx:24`
- Rule: `js-cache-storage`, `client-localstorage-schema`
- Problem: These components re-render on every stream event, and each render re-parses the JSON. The parsed value is also cast to `Record<string, Seat>` without validation or a version key (`phoneModel.loadStore` does validate its shape).
- Fix: Read once with `useState(() => seatStore.get(id))` or `useMemo` on `investigationId`. Validate the shape and add a version to the stored key.

### P3-3 Stream hook keeps `lastSequence` and `state` across investigation changes
- Where: `src/live/useInvestigationStream.ts:43-44` and `:50-134`
- Rule: `rerender-dependencies` (effect re-runs on `investigationId` but its state does not reset)
- Problem: If the route param changes without unmounting (for example `/lead/A` to `/lead/B`), `lastSequence.current` from A is sent as `lastEventId` for B, and a `'closed'` state from A persists. I did not find an in-app path that triggers it today; it is a latent hazard.
- Fix: Reset `lastSequence.current = undefined` and `setState('connecting')` at the top of the effect, or key the calling component by `investigationId`.

### P3-4 PhoneDevice re-renders on every key or pointer press and recomputes a sort each time
- Where: `src/display/PhoneDevice.tsx:95`, `:314`, `:414` (`setActivity((n) => n + 1)`), `:162` (`missedUnseen(entries, store)` runs `callsNewestFirst` again although `calls` is already memoized at `:160`)
- Rule: `rerender-use-ref-transient-values`, `js-cache-function-results`
- Fix: Keep the activity counter as a ref and re-arm the idle timer directly in the handlers. Compute `missed` from the memoized `calls`.

### P3-5 `useFitFont` reads layout inside a shrink loop
- Where: `src/display/Desk.tsx:67-73`
- Rule: `js-batch-dom-css`
- Problem: Each iteration writes `fontSize` and then reads `scrollWidth`/`scrollHeight`, forcing a reflow per step (up to about 8 per note per text change, per post-it).
- Fix: Acceptable at the current note cap (50). If it shows up in profiling, bisect on the font size or measure once at the largest size and scale.

### P3-6 Noir: hard-coded hex values in the Display bin SVG
- Where: `src/display/Desk.tsx:292-294` (`#141414`, `#6b6b6b`, `#050505`, `#2a2a2a`, `#1d1d1d`)
- Rule: project check, noir theme
- Problem: `#6b6b6b` is `--c-line`. The others are near-black values with no token. The bin is not in the doc's list of Display objects.
- Fix: Use `var(--c-line)`, `var(--c-redact)` and `var(--c-surface)`/`--c-raised` via `style` or CSS classes on the circles, or add the bin to the noir doc as an object with its own tokens.

### P3-7 Duplicate work and hidden-panel mounting on the Lead desk
- Where: `src/pages/Desk.tsx:252-253` (`accusedIds([...])` computed twice with identical input), `:216-325` (all four tab panels render at once; inactive ones are `display:none`)
- Rule: `js-cache-function-results`, `rendering-activity`
- Fix: Compute `accused` once before the JSX. Mounting all panels is deliberate, since it keeps note drafts and queries warm, so it is only worth revisiting if the desk grows heavy (`<Activity>` would keep state while skipping renders).

### P3-8 MembersList builds a formatter per render and calls `can()` twice per row
- Where: `src/components/MembersList.tsx:43` (`new Intl.DateTimeFormat` per render), `:70-71` (`can('members:remove')` twice per member)
- Rule: `js-cache-function-results`, `js-hoist-regexp` (same idea: hoist work out of the loop)
- Fix: `useMemo` the formatter on `i18n.language` (as `PhoneDevice.tsx:164` already does) and compute `const canRemove = can('members:remove')` once.

### P3-9 Repeated `Array.includes`/`find` inside map loops
- Where: `src/detective/CharactersView.tsx:88-91` (`ruledOut.includes` three times per card), `src/detective/DetectiveLive.tsx:143` (new `Set` built inline each render), `src/components/Board.tsx:46` (`charList.find` per group)
- Rule: `js-set-map-lookups`, `js-index-maps`
- Problem: The lists are tiny (a handful of characters), so this is style, not cost.
- Fix: Build a `Set`/`Map` once with `useMemo` if touching these files anyway.

### P3-10 Noise buffer regenerated for every sound burst
- Where: `src/display/sound.ts:69-74` (`noiseBuffer`, called per `burst`; `crumple` makes 7, `pen` about a dozen)
- Rule: `js-cache-function-results`
- Fix: Cache one long noise buffer on the `AudioContext` and play slices with offsets.

### P3-11 Non-lazy initial state for objects created each render
- Where: `src/display/Desk.tsx:167` (`useState(new Map())`), `src/components/EvidenceGallery.tsx:86` (`useState(new Set())`)
- Rule: `rerender-lazy-state-init`
- Fix: `useState(() => new Map())`. Trivial cost; fix only when editing nearby.

## Skipped conflicts

None. No finding above conflicts with a noir token or component rule. Two color uses were not reported on purpose: the Google "G" glyph fills in `src/components/Icons.tsx:111-114` (the doc names the Google button as a brand exception) and the SVG placeholder art in `src/preview/fixtures.ts` (preview data only, not UI).

## Noisy or irrelevant rules for this SPA

- Not applicable: `async-api-routes`, `async-suspense-boundaries` (no streaming/SSR), `bundle-defer-third-party` (no analytics), `bundle-preload`, `bundle-analyzable-paths`, `rendering-resource-hints`, `rendering-script-defer-async`, `client-passive-event-listeners` (no scroll or touch listeners; the global listeners are keydown/pointerdown), `advanced-init-once` (singletons such as `sound` and `seatStore` already live at module level).
- Already satisfied: `bundle-barrel-imports` (direct imports, icons are local), `client-swr-dedup` (TanStack Query shares keys such as `['members', id]` across components), `client-event-listeners` and cleanup (every global listener is removed), `rerender-no-inline-components` (`withHeader` and `card` are render helpers, not components), `rendering-conditional-render` (no `0 &&` patterns found), `js-tosorted-immutable` (sorts run on fresh copies).
- Noisy: `rerender-memo`, `rerender-simple-expression-in-memo` and the `useCallback` advice cut against the React 19 stance in the skill. The existing `useMemo`/`useCallback` uses (`DisplayLive` columns, `PhoneDevice` formatters, `Desk` layout, stream callbacks) each protect an effect dependency or an `Intl` construction, so I did not report them. The `js-*` micro-optimizations apply to lists of at most about 100 items here, so P3 is the right ceiling for them. `rendering-content-visibility` and `rendering-svg-precision` have nothing meaningful to act on.
- Lint disables to be aware of: `react-hooks/set-state-in-effect` is disabled in `Desk.tsx`, `Notebook.tsx` and `DisplayJoin.tsx`. The first two are real findings (P2-7). The `DisplayJoin` one is a legitimate one-time read of the URL fragment.
