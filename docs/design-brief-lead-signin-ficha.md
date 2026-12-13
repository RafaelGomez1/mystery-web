# Design brief: sign-in, "La ficha en blanco"

Replaces the archive door on `/signin` (`docs/design-brief-lead-signin-door.md`). Mockup: `docs/mockups/lead/acceso-v10-ficha.html`. To compare at phone and laptop sizes, open `acceso-v10-compare.html` through the `mockups` preview server. Theme: `docs/noir-theme.md`.

## 1. Job and audience
- **Who:** the Lead (the host), on a phone first or a laptop, before setting up a game. `/` redirects here, so this is the app's front door.
- **Job:** one action, "Continuar con Google". The page is simple and modern, and it still reads as an investigation from the first glance.
- **Mode:** Persuade, with a single plain action. The ambition shows in precision, not in scenery.

## 2. Outcome and proof
- **Success:** the Lead sees where they are and what to press within a second, presses once, and the screen responds instantly.
- **Product truth:**
  - `useLeadAuth().signIn` redirects to Google through Auth0 (`connection: 'google-oauth2'`). Google usually takes over the page within 0.5–1 s.
  - After Google, `IdentityCheck` takes the Lead's fingerprint on the same kind of card. Sign-in is that card while it is still blank, so the whole flow is one identification.

## 3. Direction
- **Thesis:** a blank archive card on the desk. It is the identity check's panel before anything happens:
  - The fingerprint slot (`PrintBox`) holds only a ghost of the print.
  - Beside the slot (stacked on a phone): the red rule, "Identifíquese", "Solo personal autorizado." and, under a dashed rule, the Google button.
  - The backdrop is the existing `.lead-room` (faint brass stripes and one lamp spot), with the same header bar as today.
- **Motion has one idea: the scanner.**
  - *Arrival (about 1.2 s, once per mount):*
    1. The card settles in out of a slight blur.
    2. The slot's brass corner ticks lock on, and the ghost print fades in from the core.
    3. The red rule draws.
    4. A 2px brass reading head sweeps left to right and reveals the heading.
    5. The line and the button rise in.
  - *Idle:* nothing moves. Hovering or focusing the button makes the ghost print a little brighter.
  - *Press:* the button drops 1px. The print draws in from the core outward (`PrintBox` `draw` mode), then the brass scan line sweeps it until Google takes over. The identity check continues the same draw and scan when the Lead comes back.
- **Implementation consequence:**
  - `SignIn.tsx` drops `ArchiveDoor` and renders a card that reuses the `.idcheck` layout and `PrintBox`.
  - `PrintBox` gains a `blank` mode: ghost ridges at about 13 % opacity, with its own arrival animation and no scan.
  - Everything else is CSS on `transform`, `opacity`, `filter` and `clip-path`. There is no pointer handler and no scene component.

## 4. Scope and boundaries
- **In:**
  - The `/signin` layout and all the states in section 5.
  - Removing `ArchiveDoor.tsx` and the `.door-scene` / `.signin` door styles from `lead.css`.
  - Updating `noir-theme.md`: drop the door's colour exceptions and its component entry, and add a short "Blank card (sign in)" entry.
  - `SignIn.test.tsx` and the `skip` selector in `e2e/layout-audit.spec.ts`.
- **Untouched:**
  - The auth flow (`useLeadAuth`, `useStalled`, `REDIRECT_STALL_MS`, the `pageshow` reset).
  - `/callback` and `IdentityCheck`.
  - The header bar and all existing copy, apart from the busy label in section 7.
- **Anti-goals:**
  - Scenery, illustrated figures or materials (wood, metal, glass).
  - Ambient loops while idle.
  - A second accent colour.
  - New labels above the heading.
  - Delaying the redirect for the animation.
  - Hiding the button behind the arrival: it works from the first frame.

## 5. States
- **Arrival:** plays once per mount. Under reduced motion, everything is already in place.
- **`isLoading`** (Auth0 checking the session): the button is disabled with the busy label, and the print stays a ghost.
- **`busy`:** the print draws, then scans. `aria-busy` is on the button.
- **`failed` / `stalled`:** the scan stops and the print fades back to a ghost. The note appears under the button with a full `--c-string-solid` border and `role="alert"`, and the button is enabled again.
- **`!configured`:** the button is disabled and the note reads "Comisaría cerrada. Vuelve en un rato.".
- **Back from Google (bfcache):** the page resets to blank and idle, as today.
- **`isAuthenticated`:** redirects to `/lead`, as today.
- **Reduced motion:** no blur, wipe, rise or scan. Pressing shows the whole print at once.

## 6. Layout
- **Phone (< 768 px):**
  - The card is centred, full width with a 16 px margin, and its contents are centred.
  - The print slot is 13.5 rem wide.
  - The heading is `clamp(3rem, 14vw, 3.75rem)`.
- **Short phones (≤ 700 px tall):** the slot shrinks to 8.5 rem and drops its "Ficha 01 / Índice D." label. Checked at 360×640: the card fits with an error note showing and nothing scrolls.
- **Laptop (≥ 768 px):**
  - The card is a 48 rem two-column grid: a 15 rem print slot, then a left-aligned readout.
  - The heading is up to 4.75 rem.
  - The card is centred in the space below the header.
- **Accessibility:**
  - The button is the only tab stop and has the 3px brass focus ring.
  - The print slot is `aria-hidden`.
  - The heading, line and note are real content.
- **Google button:** Google's light-theme spec (white, `#747775` border, the standard G), at least 52 px high and full width inside the readout.

## 7. Open decisions
- **Busy label.** "Abriendo la puerta…" no longer fits without a door. The mockup reuses the existing `identity.print.title` string, "Tomando tu huella…", which also matches the next screen. Confirm, or keep the old string.
- **Old work.** Should the door brief, the `acceso-v4`–`v9` mockups and `ArchiveDoor` be deleted (they stay in git history), or kept for reference?
- **Done when:**
  - `npm run lint`, `npm run build` and `npm test` (with the coverage gate) pass.
  - `react-review` has no open P0–P2 findings.
  - The page is checked in a browser at 390×844, 360×640 and 1440×900, in the idle, busy, failed, stalled and reduced-motion states.
  - `npm run screenshots` refreshes the `sign-in-dark` captures.
  - `impeccable detect --json --changed` has been run.
