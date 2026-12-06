# Plan: Lead detective UI (agreed in /grill-me)

Tone: night-desk detective (manila folders, paper, brass, red string, grain). UI language: Spanish (Spain), "tú"; product name placeholder "Mystery" in one constant. Case content is Spanish and comes from the API.

## Scope
Lead view only; Display and Detective later (shared theme, API clients, SSE core). Slices: (1) shell, sign-in, callback bootstrap, case list; (2) lobby; (3) stage control and evidences; (4) board and members; (5) phone, accusation, end states. **This build = slice 1.**

## Slice 1
- `/signin`: themed page, one "Continuar con Google" button -> Auth0 (`connection: google-oauth2`), PKCE, API audience, in-memory tokens, refresh rotation.
- `/callback`: loading screen, `POST /users` with `X-Id-Token` on every sign-in. `MISSING_EMAIL` has its own state with sign-out; other errors offer retry.
- `/lead`: case list (`GET /cases`: cover, title, purchase date), one "Abrir expediente" per case -> `POST /investigations`; spec returns 200 for new and existing, so the message is neutral (backend gap, no way to tell). Then `registerLead` once per browser, seat stored in a `SeatStore` (localStorage), route to `/lead/:investigationId` showing the desk shell with display code and placeholder tabs.
- Desk shell: phone bottom tabs (Acciones, Caso, Tablero, Miembros, Teléfono), tablet left rail, laptop three panels, TV large type and focus rings.
- Header: user name, sign out (clears Auth0 session and seats). Expired session -> `/signin`, return to previous path.
- `/join` stub (in theme).

## Stack
React 19, react-router, TanStack Query, @auth0/auth0-react, react-i18next (es-ES only), openapi-typescript types from `api/openapi.yaml`, plain CSS variables, self-hosted fonts, Vitest + Testing Library.
Env: `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE`, `VITE_API_BASE_URL`, `VITE_PUBLIC_APP_URL` (`.env.example` committed).

## Constraints
No audio in this slice. Lobby: display code typed only, QR only for the detective invite code (slice 2). No hard-coded user strings. Done = lint + build pass, Vitest for auth gate/bootstrap, browser checks at phone/tablet/laptop/TV; the real Google login is verified manually by the user.
