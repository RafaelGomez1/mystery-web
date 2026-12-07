# Plan: Lead redesign, noir editorial (agreed in /grill-me)

Inputs: `PRODUCT.md`, `DESIGN.md`, `docs/mockups/lead/` (approved static mockups), the reference palette from designmd.app "Noir Detetive".

## Scope
The whole Lead surface: SignIn, Callback, CaseList and the Desk (Investigación, Evidencias, Tablero, Sala), plus the shared status panels and dialogs when they appear inside the Lead. Behaviour, API, routes and token-scope gating are unchanged. Spanish copy (es-ES, informal "tú") may change. Detective and Display keep their current tokens and light theme until their own redesign.

## Direction
- Noir editorial, dark only. Base `#0F0F0F`, text `#D4D4D4`, one action accent `#E8C547`, alarm and danger `#FF2D2D`, Blood Wine `#5C0A0A` as a decorative tint. Smoke grey `#4A4A4A` only for fills; borders and muted text use lighter greys that pass contrast.
- League Gothic for headlines, Atkinson Hyperlegible for text and controls, JetBrains Mono for datelines, stamps, counters and the display code. Special Elite is not used on the Lead.
- No grain, rain, spotlight, vignette animation, typewriter animation or hover scale. One static noir device (blind-shadow bands) behind SignIn and CaseList only. Motion is limited to short transform and opacity transitions and is removed under reduced motion.
- Headlines carry a dry newsroom tone; controls, errors and permission notices stay literal.

## Desk structure
- Phone first (bottom nav, one task per screen), then laptop (left rail, two columns), tablet last (it only has to work).
- Investigación: the live loop. One yellow panel carries the next step in order: next hint, then the solution (with confirm), then unlock the next stage. On the last stage it points to the accusation. The hint ladder shows hints as black bars labelled "Sin revelar" until revealed (the Lead can still read them). The accusation ("¿Quién fue?") appears only on the last stage.
- Evidencias: the evidence gallery. The in-game phone is no longer on the Lead; it is a Display-only experience.
- Tablero: add-note form and notes grouped by character. The corcho preview was dropped.
- Sala: display code, invite, members and a "Zona de peligro" holding "Abandonar la investigación".
- Header: the Lead's own live-connection state and a chip with the number of registered people ("en la mesa"). The API has no presence, so nothing claims who is online.
- One permission notice per section instead of one per button.

## Constraints
Spanish only, all copy in `src/i18n/es.ts`; 44 px tap targets, visible focus ring, no text under 13 px, WCAG AA contrast; coverage gate 90% lines/statements and 85% branches.

## Done means
`npm run lint`, `npm run build`, `npm run test:coverage` and `npm run test:e2e` pass, and the Lead screenshots in `docs/screenshots/` are refreshed (dark only).
