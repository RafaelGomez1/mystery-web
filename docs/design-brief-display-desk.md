# Design brief: Display "the desk"

Source of truth for decisions: `docs/plan.md` (agreed in /grill-me). This brief turns it into build intent.

## 1. Job and audience
- **Surface:** the shared wall Display (`/display/:id`). Mode: **Experience** (the visitor is inside the artifact) with Operate details (question strip, controls).
- **Audience:** a group of friends in one room, reading from 2–4 m away on a TV/laptop-on-HDMI, hands off the keyboard most of the time. Calm, curious, a little tense.
- **Job:** make the investigation feel physical. The board and the phone are the show. The room should read the active question without effort.

## 2. Outcome and proof
- A person walks in, sees a messy but legible detective desk seen from above: portraits all around a dark board, a yellow post-it per note, an open notebook of general notes, a phone that lights up, buzzes and rings.
- Success: every note reachable at a glance; live events are noticed and understood (a note being written, edited, thrown away; a message or call arriving). Nothing is a grid.
- Truth unique to this product: three-screen live play over SSE. The animations are the visible proof that the Lead just did something.

## 3. Selected direction
- **Visual authority:** the Lead's noir editorial system (`src/styles/lead.css`), extended to physical objects. Not the legacy warm "night desk". The warm palette is retired for Display.
- **World:** a dark desk lit from top-left. Colour is scarce: the only saturated things are yellow post-its and brass pins; red is alarm only. Everything else is grayscale (photos keep their own colour).
- **Structural thesis:** one landscape canvas, three zones: board (~72% width), notebook (desk, lower-left of the board area), phone (right). A slim question strip sits on top. No panel chrome around the objects: they lie on the desk.
- **Focal moment:** a note being written onto a post-it and pinned; a call ringing on the phone.
- **Implementation consequence:** objects are positioned by a deterministic layout function (pure, tested), animations are CSS transform/opacity driven by a queue of jobs derived from SSE events. Sound is synthesized.

## 4. Scope and boundaries
- Full Display rebuild: `StageBand` → question strip, `CharacterBoard` → desk board + notebook, `PhoneDock` → realistic phone with Calls and Messages apps, sound engine extended. Takeover, ViewNav, evidence gallery, SoundGate, status panels are kept and restyled.
- Untouched: routes, data layer, SSE hook, `DisplayJoin` (restyled only if trivial), Lead and Detective screens, backend contract.
- **Anti-goals:** no red strings, no paging of the board, no brand marks on the phone, no emoji icons, no decorative props beyond the wastebasket, no grid layout, no text smaller than the floor below.

## 5. States and ranges
- Characters: 3–12 typical (fixtures: 4), up to ~16. Notes per character: 0–6 typical, up to ~10. General notes: 0–15, up to ~30 (notebook pages). Phone entries: 0–40.
- States: loading, error, terminal, replaced, empty board (no notes: photos only, blank notebook page), no phone events yet (lock screen), call ringing / in call / missed, new vs replayed entries, takeover over desk, focused character, reduced motion, muted/locked sound, overflow (pile-up), long note text, long question text.
- Text floors: post-it text ≥ 24px at 1080p (root scales on TV, see `useWallRoot`); nothing under 12px anywhere; body ≥ 16px on small screens.

## 6. Interaction and layout
- **Question strip:** full width, ~3.5–4.5rem tall, challenge wraps to two lines max (font steps down with length, never ellipsis). Chips (stage n/total, hints) left under or beside the title; right cluster: lamp, detectives badge, sound, view switch. For `culpritSelection`: fixed prompt.
- **Board:** charcoal felt/cork, faint grain, 1px inner edge, slightly lifted from the desk. Polaroids (grayscale frame, name in typewriter-free League Gothic caption), brass pin, seeded tilt ±3°. Slots: stable around the perimeter and middle; post-its fan beside the photo (offset, rotate ±4°), newest on top when crowded.
- **Notebook:** open two-page spread on the desk, paper `#d4d4d4`, ruled lines, Caveat ink `#0f0f0f`, spine shadow, page indicator, flip to latest change.
- **Wastebasket:** small top-down bin in the desk corner nearest the board.
- **Phone:** portrait body, 4–6° tilt, metal frame, punch-hole camera, status bar, lock → home → app. Banner notification; auto-open after ~2 s; idle return 30 s; all reachable by mouse, touch and d-pad (`P`).
- **Focus-zoom, takeover, Pruebas view:** overlay the desk with dimmed backdrop (no blur).
- **Responsive:** landscape ≥ 1024px full desk. Portrait/narrow: strip on top, board, notebook stacked below, phone as floating button expanding over the board.
- **Feedback & transitions:** create (drop, write, pin), edit (lift, scratch, rewrite, pin, glow), remove (unpin, crumple, arc to bin). Notebook write/scribble/slide-up. Phone: shake + vibrate, banner slide, ring pulse. All transform/opacity; queued; replays and first load never animate; reduced motion = fades.

## 7. Constraints and open decisions
- React 19 + TS, plain global CSS, class names unique across stylesheets. Tokens scoped (e.g. `.desk`) so Detective can reuse later. No new dependencies.
- All copy in `src/i18n/es.ts` (es-ES, "tú").
- Coverage gate 90% lines/statements, 85% branches; animation/layout/call logic in pure modules.
- Sound: Web Audio synthesis only; respects mute/volume/gate; no autoplay before unlock.
- A11y: handwriting text also exists as plain accessible text; focus ring 3px brass; tap targets 44px (72px on TV); polite live-region announcements for new notes/messages/calls; d-pad reachability for phone, notebook pages, focus-zoom.
- Not to invent: message image URLs (placeholder only), call-state API (client-only state).
- Open/followed up: Detective and other screens onto noir; backend image URL and call state.
