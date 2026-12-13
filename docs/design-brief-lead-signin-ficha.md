# Design brief: sign-in, "La ficha dactilar"

Replaces the archive door on `/signin` (`docs/design-brief-lead-signin-door.md`) and the blank-card version (v10).
- **Mockup:** `docs/mockups/lead/acceso-v11-huella.html`.
- **Phone and laptop side by side:** `acceso-v11-compare.html`, opened through a preview server.
- **Layout reference:** `acceso-v3.html`, the manila folder.
- **Theme:** `docs/noir-theme.md`.

## 1. Job and audience
- **Who:** the Lead (the host), on a phone first or a laptop. `/` redirects here, so this is the app's front door.
- **Job:** one action, "Continuar con Google". The page is simple and modern, and the investigation is carried by one object on the desk.
- **Mode:** Persuade, with a single plain action.

## 2. Outcome and proof
- **Success:** the Lead sees where they are and what to press within a second, presses once, and the screen responds instantly.
- **Product truth:**
  - `useLeadAuth().signIn` redirects to Google through Auth0 (`connection: 'google-oauth2'`). Google usually takes over within 0.5–1 s.
  - After Google, `IdentityCheck` compares the same seeded whorl (`fingerprint.ts`). The sign-in card shows that print, so the handoff is one identification.

## 3. Direction
- **Thesis: v3's layout with the fingerprint as its own object.**
  - The sign-in sits directly on the desk, with no panel: the red rule, "Identifíquese", "Solo personal autorizado." and the Google button.
  - The hero is a cream fingerprint record card: a "Ficha dactilar" header, ruled fields (Nombre redacted, Mano: Derecha), and one ruled print box labelled "Índice D." with the whorl inked inside.
  - The card has a brass paper clip and a worn red "Sin cotejar" stamp. It lies tilted 2° on an older card, under the lamp.
- **Placement:** beside the text on a laptop. On a phone the card sits on top as the hero and the sign-in goes under it, as in v3.
- **Motion:**
  - *Arrival (about 1.6 s, once):*
    1. The card lands and the older card settles under it.
    2. The clip snaps on.
    3. The print is rolled on, with ink spreading from the core outward.
    4. "Sin cotejar" is stamped.
    5. Meanwhile the rule draws and the heading, line and button rise in.
  - *Idle:* nothing moves. Hovering or focusing the button runs one brass scan down the print box.
  - *Press:*
    1. The button drops 1px and reads "Tomando tu huella…".
    2. The stamp lifts.
    3. A brass scan loops over the print, the one allowed loop because it is a loader.
    4. Dark-brass circles mark the ridge endings one by one, the same marks the identity check uses, until Google takes over.
  - *Failure or stall:* the scan and the marks stop, the stamp returns, and the note shows under the button.
- **Implementation consequence:**
  - A new decorative `PrintCard` component (`aria-hidden`) renders the record card. It reuses `buildPrint()` for the ridges and marks, and takes a single `taking` prop.
  - The black `.signin__card` panel and the `PrintBox` `blank` mode from v10 are removed. `PrintBox` stays as it is for the loaders.
  - The card's material comes from v3: the SVG paper grain, the stamp-wear mask and the clip.
  - The ink edge is a static SVG displacement filter, which is never animated.

## 4. Scope and boundaries
- **In:**
  - The `/signin` layout and the states in section 5.
  - `PrintCard`, and the `.signin` styles in `lead.css`.
  - In `noir-theme.md`: the card's object colours (card `#ece5d3`, ink `#1c1a17`, mark `#8f6400`, the existing stamp ink, the clip brass), listed with the Display's other desk objects, and the sign-in entry.
  - `SignIn.test.tsx` and the `PrintBox` changes from v10.
- **Untouched:**
  - The auth flow, `/callback`, `IdentityCheck` and `PrintBox` for the loaders.
  - The header bar and all copy.
- **Anti-goals:**
  - A panel around the sign-in.
  - Scenery beyond the one card.
  - Ambient loops while idle.
  - Delaying the redirect for the animation.
  - Text the Lead must read printed on the card. The card's words are props, and the real content is the heading, line, button and note.

## 5. States
- **`isLoading`:** the button is disabled with the busy label, and the card is at rest.
- **`busy`:** scan and marks.
- **`failed` / `stalled`:** the card returns to rest. The note has a full `--c-string-solid` border and `role="alert"`, and the button is enabled again.
- **`!configured`:** the button is disabled and the note reads "Comisaría cerrada. Vuelve en un rato.".
- **Back from Google (bfcache):** the page resets to rest.
- **`isAuthenticated`:** redirects to `/lead`.
- **Reduced motion:** everything is in place, with no landing, roll, stamp or scan. Pressing shows the marks.

## 6. Layout
- **Laptop (≥ 820 px):**
  - Two columns in a 72 rem stage: the sign-in on the left (max 26 rem, heading up to 6 rem), the 25 rem card on the right.
- **Phone (< 820 px):**
  - The card (min(66vw, 15.5 rem)) on top, the sign-in under it, full width.
  - The heading is `clamp(3.25rem, 15vw, 4.5rem)`.
- **Short phones (≤ 700 px tall):** the card is 11 rem. Checked at 360×640: it fits with the stall note showing and nothing scrolls.
- **Accessibility:** the button is the only tab stop and has the 3px brass focus ring. The whole card is `aria-hidden`.

## 7. Constraints and open decisions
- **Theme exceptions:**
  - The card is a desk object, like the Display's polaroids and post-its, so tilt, paper grain, a lifted shadow and a stamp are allowed on it.
  - No panel or dialog gets any of these.
- **Not yet decided:** whether v10's blank-card code, which is in the working tree and uncommitted, is replaced outright. That is the assumption here.
- **Done when:**
  - `npm run lint`, `npm run build` and `npm test` (with the coverage gate) pass.
  - `react-review` has no open P0–P2 findings.
  - The page is checked in a browser at 390×844, 360×640 and 1440×900, in every state and with reduced motion.
  - `npm run screenshots` has been run, which must happen outside the sandbox.
  - The impeccable detector has been run.
