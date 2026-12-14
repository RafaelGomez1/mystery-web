# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Groups of friends playing a cooperative detective game, usually together in one room and sometimes across locations (remote play confirmed as in scope).
- **Lead**: the signed-in owner of a purchased case; the game master who runs the investigation. Phone first, then laptop, then tablet.
- **Display**: an anonymous shared screen (TV, large monitor or laptop) that shows the public game state to the room.
- **Detectives**: friends on their own phones, no account, who join with a short-lived invite code and follow along.

## Product Purpose
Kulprits lets a host run a purchased mystery case for friends: reveal hints, unlock stages, manage evidence and the board, and finally accuse the culprit. Success is a group that stays engaged in the investigation together, with the host able to run it without friction.

## Positioning
Three-screen play: Lead, shared Display and Detective phones work as one coordinated live session over a single event stream per seat. A neighboring detective game could not truthfully claim this coordinated, live, multi-device structure.

## Operating Context
- Live updates arrive over Server-Sent Events, one stream per seat; everything else is JSON over HTTPS.
- The Lead uses Auth0 (Authorization Code + PKCE) plus a seat cookie. Display (8-digit display code) and Detective (10-minute invite code) never hold an account or Bearer token.
- One seat cookie per investigation per browser: Lead and Display of the same investigation must be on different browsers or devices.
- Display codes and invite codes are secrets; never log them.

## Capabilities and Constraints
- Spanish only (es-ES, informal "tú"); all user-facing copy lives in `src/i18n/es.ts`.
- The wall Display scales up for TV viewing; Lead and Detective experiences do not scale with screen size.
- The in-game phone (case phone feed) is a Display-only experience; the Lead never sees it. Whether a call was answered or missed is kept only in the Display's browser (no backend state).
- Every surface (Lead, Display, Detective) is dark only, in the same noir editorial theme (`docs/noir-theme.md`).
- Guests (Display, Detective) never sign in; only the Lead authenticates.
- Lead actions are gated by token scopes (cases:search, investigations:create, issue-invite-code, reveal-hint, reveal-solution, unlock-next-stage, start-accusation, solve, abandon); the UI hides or disables actions when a scope is missing.
- Routes: `/lead` (Mis casos), `/lead/catalogo` (catalogue) and `/lead/catalogo/:caseReference` (case page, buying), `/lead/:investigationId` (desk), `/join` and `/detective/:id`, `/display/join` and `/display/:id`, `/signin`, `/callback`.
- Lead desk sections: Investigación (live hint/solution/unlock loop, then the accusation: the Lead opens it with "Iniciar acusación" and picks from the portraits), Evidencias, Tablero, Sala (display code, invites, members, abandon).
- Not confirmed as binding: `DESIGN.md` and `docs/ui-*.md` are proposals and working records, not fixed requirements.

## Evidence on Hand
- Product and API definition: `docs/ui-product-definition.md`, `docs/ui-views-and-experience.md`, `docs/ui-gaps-and-frontend-plan.md`.
- Backend contract: `src/api/schema.d.ts`.
- No testimonials, customer quotes, benchmarks or pricing are recorded; future work must not invent them.

## Product Principles
1. The room comes first: the shared Display serves everyone present; phones serve the individual.
2. Guests join in seconds with a code, never an account.
3. The Lead stays in control: every game-changing action is deliberate and recoverable where possible.
4. Secrets stay secret: codes and tokens never leak into logs, URLs or analytics.
5. Every device role gets only what it should see.

## Accessibility & Inclusion
No product-specific standard was confirmed. Tap-target and contrast targets in `DESIGN.md` are proposals, not requirements.
