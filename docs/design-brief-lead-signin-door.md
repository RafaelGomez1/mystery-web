# Design brief: sign-in, "La puerta del archivo"

> Superseded by `docs/design-brief-lead-signin-ficha.md` (the blank card). `ArchiveDoor` was removed; kept for history.

Replaces the manila dossier on `/signin`. Approved mockup: `docs/mockups/lead/acceso-v4-puerta.html` (side by side at phone and laptop size in `acceso-v4-compare.html`). Theme: `docs/noir-theme.md`. Copy: `docs/copy-noir.md`.

## 1. Job and audience
- **Who:** the Lead (the host), on a phone or a laptop, before setting up a game. `/` redirects here, so this is the app's front door and usually the first screen anyone sees.
- **Job:** one action, "Continuar con Google". The page should make that step feel like walking into the station's archive, without slowing it down.
- **Mode:** Persuade (a front door), but with a single plain action.

## 2. Outcome and proof
- **Success:** the Lead sees at a glance where they are and what to press, presses it once, and the scene responds instantly.
- **Product truth:** `useLeadAuth().signIn` redirects to Google through Auth0. Google often takes over the page within 0.5–1 s, so the first beat of the opening (the press, the light, the officer stepping up, the lever) is what most people actually see. The full opening only plays out when Google is slow.
- **Evidence:** the approved mockup at 1440×900, 390×844 and 360×640, in the idle, opening, failed, stalled and reduced-motion states.

## 3. Direction
- **Thesis:** the page is the archive's office door, seen from a dark corridor:
  - A dark stained-wood door in a moulded frame.
  - Reeded frosted glass in the upper half, with "Identifíquese" and "Solo personal autorizado." painted on it in black sign-painter's lettering with a thin antique-gold outline, and the red rule painted above them.
  - A nickel lever handle on a tall rosette plate with a keyhole.
  - A nickel bell plate (screwed bezel, black enamel face) on the lower panel, holding the Google button and any error note.
  - Behind the glass, the soft shadow of a uniformed police officer: front-facing, hands on hips, peaked cap, duty belt.
- **Arrival (about 1.5 s, on every mount):**
  1. The light behind the glass comes on with a short flicker.
  2. The officer walks in from the right and stops.
  3. The lettering is painted on from left to right, then the red rule draws and the subtitle is painted on.
- **Idle (no loops):**
  - The officer's shadow drifts toward the pointer (up to ±16 % of the door frame's width), or toward the last tap on touch screens.
  - Hovering over or focusing the button makes him step up to the glass, so his shadow grows and sharpens.
- **Opening (about 2 s, while `busy`):**
  1. The bell button presses in, the glass light rises a little, and he steps closer.
  2. The lever turns down.
  3. The door swings fully open into the room, taking the lettering and the button with it.
  4. Behind it is a dark office: one desk lamp, faint light through the blinds, and the officer sharp and black against it. He steps aside.
  5. The view moves through the doorway while the header fades.
  6. The screen ends in the app's near-black, never bright light.
  - The button reads "Abriendo la puerta…".
- **Failed or stalled:** the opening reverses. The view backs out, the door swings shut with a small thud, the lever springs back, and the officer is behind the glass again. The note appears on the bell plate.
- **Implementation consequence:**
  - A new `ArchiveDoor` scene component replaces `Dossier` in `SignIn.tsx`. It is driven by props only: `opening` (= `busy`) and `shut` (failed or stalled, to play the thud).
  - The heading, subtitle, button and note stay real page content. They are placed inside the door so they move with it.
  - The officer is an inline SVG symbol, taken from the mockup's `#man` path. It is an original drawing and was not traced from the reference images.
  - Motion is CSS transitions on individual transform properties. The pointer drift is a CSS variable set from a `pointermove` handler; the handler is passive, throttled to one update per animation frame, and off while opening.

## 4. Scope and boundaries
- **In:**
  - `/signin` layout and scene, in all the states in section 5.
  - The `.signin` and `.dossier` styles in `lead.css`.
  - The tests that assert on `.dossier`: `SignIn.test.tsx` lines 86–92 move to the door's open/shut classes, and the `skip` selector in `e2e/layout-audit.spec.ts` changes to the door scene.
  - Removing the `signIn.dossierTab` and `dossierStatus` strings once they are unused.
- **Untouched:**
  - The auth flow (`useLeadAuth`, `useStalled`, `REDIRECT_STALL_MS`).
  - `/callback` and the `IdentityCheck` fingerprint screen.
  - The header bar (brand + "Archivo central").
  - All existing copy.
  - The typed-paper tokens (`--c-manila-ink`, `--c-file-paper`, `--c-stamp-ink`), which the Display still uses. The four kraft tokens only the folder used are removed.
- **Anti-goals:**
  - Ambient loops, sound, or any gesture required to sign in.
  - New copy or invented labels above the heading.
  - A bright or white flood.
  - A cartoon figure.
  - Delaying the redirect so the animation can finish.
  - Hiding the button or the note behind the animation.

## 5. States and ranges
- **Arrival:** plays once per mount. Reduced motion: everything appears at once.
- **`isLoading`** (the Auth0 SDK checking the session): the button is disabled and reads "Abriendo la puerta…", as it does today, but **the door stays shut**. Only a press (`busy`) opens it.
- **`busy`:** the opening sequence plays.
- **`failed`:** the door shuts and the bell plate shows "No te tenemos fichado. Prueba otra vez.". The button is enabled again.
- **`stalled`** (8 s with no redirect): the same as failed, with "La ventana de Google no se ha abierto. Pulsa otra vez.".
- **`!configured`:** the door is shut, the button disabled, and the bell plate shows "Comisaría cerrada. Vuelve en un rato.".
- **Back from Google:** when the browser restores the page from its back/forward cache, it can come back mid-opening. On `pageshow` with `persisted`, reset to shut, idle and enabled.
- **`isAuthenticated`:** redirects to `/lead` with no scene, as today.
- **Reduced motion:**
  - Nothing travels: no walk, no swing, no zoom, no drift, no paint wipe.
  - Opening becomes the light rising and the screen dimming to near-black. Failed or stalled fades back.

## 6. Interaction and layout
- **Phone (< 768 px):**
  - The door fills the width, inside a 10 px frame on each side. The glass is about 42 % of the screen height.
  - The handle sits on the wood rail and the bell plate in the lower third, within thumb reach.
  - It fits a 360×640 screen without scrolling.
- **Laptop (≥ 768 px):** a 600 px door centred in a corridor (wall and wainscot), with the header across the top.
- **Hierarchy:** heading, subtitle, button. The button is the only control, the only tab stop and has a visible focus ring. The scene is `aria-hidden`; the button's `aria-busy` and the note's `role="alert"` carry the state.
- **Google button:**
  - Keep Google's light-theme spec: white fill, `#747775` border, the standard G logo, "Continuar con Google" on one line.
  - At least 52 px high, and full width inside the plate.
  - The press is a 1 px drop.

## 7. Constraints and open decisions
- **Theme exceptions (deliberate, to record in `noir-theme.md` when built):**
  - Text painted on frosted glass, which bends "text on solid surfaces".
  - Rendered materials and small drop shadows on the handle and plate, beyond the flat rule.
  - The antique-gold outline `#a8843f` is lettering, not the brass action accent.
  - The amber of the glass is light, not a new accent.
  - The brass accent is unused on this screen; the Google button is the action.
- **Contrast:**
  - Check the subtitle at 4.5:1 or better, and the heading at 3:1 or better, against the darkest point of the glass gradient, including while the officer's shadow sits behind them.
  - The error note on the black enamel face uses `--c-string` and must stay at 4.5:1 or better.
- **Flashing:** the arrival flicker may dip at most twice and must stay under the three-flashes-per-second rule. With reduced motion there is no flicker.
- **Performance:**
  - No raster images: gradients, one small SVG noise texture and one SVG figure.
  - The blur on the figure is static. Animate only `transform`, `opacity` and `clip-path`.
  - `will-change` only while opening or closing.
  - Check on a mid-range phone.
- **Localisation:** Spanish only today. The heading scales with the screen width; a longer string wraps on the glass rather than shrinking below the body-text minimum.
- **Mockups:** `acceso-v4-puerta.html` is the reference. The drawer variant (`acceso-v4-cajon.html`) and the `.impeccable/mocks/decision/` sketches were rejected and can be deleted.
- **Done when:**
  - `npm run lint`, `npm run build` and `npm test` (with the coverage gate) pass.
  - `react-review` has no open P0–P2 findings.
  - The page is checked in a browser at phone and laptop size, including the opening, failed, stalled and reduced-motion states.
  - `npm run screenshots` refreshes the `sign-in-dark` captures.
  - The impeccable detector (`impeccable detect --json --changed`) is run on the change.
