# Design brief: Lead briefing ("Cómo se juega")

Status: **built** (2026-12-11): `src/components/Briefing.tsx`, `briefingStore.ts`, `src/styles/briefing.css`, wired in `src/pages/Desk.tsx`. The "no invite permission" state from the mockup is not built: the invite panel has no scope gate today. Visual authority: `docs/noir-theme.md` (established world, no new one). Related: `docs/design-brief-lead-desk-v3.md` (desk), `docs/ui-views-and-experience.md` §5.5 (the lobby idea this partly replaces).

## 1. Job and audience
- **Who:** the Lead, on their phone (then laptop, tablet), right after "Abrir expediente" on a case. Friends are usually already in the room, waiting; the Lead is the one who has to explain the game to them.
- **Mode:** **Operate**, with a Read layer. The Lead needs to understand the three seats well enough to explain them aloud *and* leave with the room ready. It is not a marketing tour.
- **Lead only.** Display and Detective screens stay as they are (the Detective keeps today's "Tu nombre en este caso es…" welcome). The Lead is the one who tells the group what to do.

## 2. Outcome and proof
- **Success:** within ~2 minutes the Lead (a) knows what each seat does, (b) has the Pantalla de la sala connected on another device, (c) has detectives joining, and (d) lands on Investigación at stage 1 knowing the hint → solución → siguiente etapa loop and that the accusation comes at the end with 3 attempts.
- **Product truth to carry** (from PRODUCT.md, nothing invented):
  - **Tú, el Líder:** you run the case from your phone. You hold the hints and the solution and decide when to show them, you unlock stages, write the board, and make the accusation. Nobody else can change the game.
  - **La Pantalla de la sala:** a TV or laptop everyone can see, with no account. Shows the stage, revealed hints, evidence, the board, and the case phone (calls and messages arrive only there, with sound). It must be on **another device or browser** than yours.
  - **Los Detectives:** your friends on their own phones, no account, joining with a 10-minute invite code. Each gets a random name, follows the stage, revealed hints, evidence and characters. They read and talk; you act.
  - **How a stage goes:** challenge → the group discusses → reveal hints in order if they're stuck → reveal the solution when they've got it (or give up) → unlock the next stage. A revealed hint or solution can't be hidden again.
  - **The accusation:** on the last stage you open it ("Iniciar acusación"), the Pantalla shows the suspects, you point at one with the group. 3 wrong attempts and the case ends; the culprit is shown on every screen.

## 3. Selected direction
- **Thesis: the briefing folder.** Before the first case, a detective is handed a short briefing. Here it is a step-through of 5 numbered sheets, in the same case-file grammar as the desk (League Gothic masthead, red rule, mono labels, typed body, stamps), so learning it *is* learning the desk's vocabulary.
- **Sequence** (one sheet per step, progress as the same 3-segment rail the desk uses for stages, here 5 segments):
  1. **Tú diriges el caso.** The three seats in one view: your phone, the shared screen, their phones, with a one-line job each. Sets the mental model before any detail.
  2. **La Pantalla de la sala.** What it shows; "ábrela en otro dispositivo". *Setup:* the 8-digit display code, large and split 4+4 (same as Sala), the address to type it at, and a live lamp that turns to "Pantalla conectada" when the display joins (`member.joined`).
  3. **Los Detectives.** What they see and that they don't touch the game. *Setup:* the existing `InvitePanel` (code, QR, countdown) and a live count of who has joined, with their names as they arrive.
  4. **Así avanza una etapa** (fits without scrolling: on laptop one row per part with number circle | caption | miniature on the right, the warning on the intro line; on phone one row per part with the miniature left of its caption and the warning as a box underneath). The loop, illustrated with the **real** desk pieces in miniature (a sealed hint card with its "SIN REVELAR" stamp → revealed; the "CONFIDENCIAL" solution; the "Desbloquear la siguiente etapa" button), so the Lead recognizes them on the next screen. Note: nothing can be hidden again.
  5. **La acusación.** Last stage only; the suspects on the Pantalla; 3 attempts (the existing `AttemptPips`). Primary action: **"Empezar el caso"** → Investigación.
- **Focal moment:** step 2 or 3 going live: the Lead watches the room connect (lamp turns on, detective names drop in) while still reading. That's the payoff of explaining-while-setting-up. No new motion beyond what the desk already uses; reduced motion shows the end state.
- **Implementation consequence:** a full-screen sheet over the Desk route (not a new route), reusing `InvitePanel`, the display-code block from Sala, `ConnectionLamp`, `AttemptPips` and the stamp/card styles. The desk keeps streaming underneath, so joins update live.

## 4. Scope and boundaries
- **Build:** the 5-step briefing sheet; a "Cómo se juega" entry to reopen it (in the desk header or Sala, with `IconHelp`); first-time trigger; `briefing.*` copy in `es.ts`; tests; screenshots; mockups first (phone + laptop) per the mockups-before-UI rule.
- **Trigger:** opens automatically the **first time** this browser opens any investigation as Lead (remembered locally); afterwards only on demand. Skippable from every step ("Saltar" → desk); skipping counts as seen.
- **Not a lobby:** the investigation is already live at stage 1 behind the sheet; nothing waits on it, no backend change.
- **Untouched:** Display and Detective surfaces, the desk sections and their behavior, Sala (it keeps its own codes and member list; the briefing reuses its parts, doesn't replace them).
- **Anti-goals:** no coach marks or spotlight overlays on the desk; no carousel-dot onboarding with stock illustrations or emoji; no "¡Bienvenido a Mystery!" marketing tone; no case content (stage text, hints, culprit) in the briefing: it is generic to every case; no mandatory gating (the Lead can always skip to the desk).

## 5. States and ranges
- **Display code:** available (just opened the case) → show it; **hidden** (`desk.displayCodeHidden`: Lead reopened on another browser) → explain the Pantalla, say the code only shows when the case is opened, and offer Sala; already connected → lamp on, code collapsed with "Pantalla conectada".
- **Invites:** scope `issue-invite-code` missing → explain the role, hide setup, with the existing `actions.noScope` reason; code expired → `InvitePanel`'s own renew; 0 detectives → "Aún no ha entrado nadie" (not an error); 1–8+ names → wraps, then "+N".
- **Re-entry:** opened on demand mid-game (any stage, even the last) → same 5 steps, starts at step 1, closing returns to the section the Lead was on. Setup parts show the live state (already connected / already joined).
- **Stream lost while on a step:** the existing `ConnectionLamp` state; the step stays readable.
- **First-time flag and sign-out:** `Session.tsx` clears all of `localStorage` on sign-out, so the flag would reset. See open decisions.

## 6. Interaction and layout
- **Phone:** full-height sheet, one step per screen, masthead + body + setup block, sticky foot bar with "Atrás" (ghost) and "Siguiente" (the step's primary; yellow only on step 5 "Empezar el caso"). "Saltar" top-right. Swipe is optional sugar, buttons are the contract.
- **Laptop/tablet (≥ 760px):** centered sheet (~40rem) over the dimmed desk; step rail on top; same buttons. No side-by-side "all steps" layout.
- **Accessibility:** `role="dialog"` with `aria-modal`, focus to each step's heading on change, Escape = Saltar, live "Pantalla conectada" / "Ha entrado {{name}}" announced via `role="status"`; display code read digit-by-digit (as Sala); tap targets ≥ 44px; 3px brass focus ring.

## 7. Constraints and open decisions
- Spanish only (`es.ts`, informal "tú"), dark only, existing tokens and components; roles named as the app already does: **Líder**, **Pantalla de la sala**, **Detectives**.
- **Decide before building:**
  1. Should the "seen" flag survive sign-out (store it outside the cleared keys) or reset per sign-in? Recommend: survive.
  2. ~~Entry point~~ **Decided:** a bare `IconHelp` "?" icon button in the desk header (name in `aria-label`/tooltip, no text label, so the header stays uncluttered).
  3. The Display join address to show in step 2 (the real public URL of `/display/join`), and whether the Pantalla should get a QR too (it's usually a TV, so likely not).
- **Mockups (awaiting approval):** `docs/mockups/lead/briefing.html` + `briefing.css`, every step, in every state, fits without scrolling at 360×800, 390×844, 1024×768 and 1280×800 (keep the copy short to hold this). States from the bar or the hash (`#step=3&invite=live&joined=3`, `code=shown|connected|hidden`, `invite=idle|live|noscope`, `joined=0|3|12`, `mode=first|again`, `sheet=closed`, `nomock`). "Simular entradas" plays the focal moment. `mystery.app/display/join` is a placeholder address. On a phone the live setup (code, invite) comes before the explanation lists so it is in reach without scrolling.

## Revision 2026-12-12: the invite QR on step 3

- **Bug fixed:** closing the invite QR window (X, click outside, Escape) closed the whole guide. React passes a nested dialog's `close` event up to the parent dialog's `onClose`, so the guide now only reacts to its own close.
- **Laptop (≥760px):** once a code is issued, the QR sits inside step 3, in the right column on the app's paper colours, with "Escanéalo con el móvil / Vale durante 10 minutos." and a copy button. There's no window on top of the guide. "Han entrado" stays right under it; next to the QR the names keep to two rows, newest first, and the brass count carries the total. The QR is 9.75rem, or 8.25rem on laptops up to 1100px wide or 820px tall and on tablets.
- **Phone:** unchanged: "Mostrar QR" opens the QR window over the step, and closing it returns to the step.
- **Names everywhere are newest first,** so someone who just joined is always on screen.
- Mockup: `docs/mockups/lead/briefing.html#step=3&invite=live&joined=3` (approved and built 2026-12-12).

## Revision 2026-12-12 (b): the QR stands alone

The side-by-side QR + text looked out of place: the text was squeezed, the copy button floated, and the left column was empty under the list.
- **Laptop/tablet:** the QR is centred in its card like a printed ticket (11rem; 9.5rem on laptops up to 1100px wide or 820px tall and on tablets), with one caption under a dashed perforation: "Escanéalo con el móvil" / "Vale durante 10 minutos." on the left and the copy button on the right.
- **"Han entrado" moves to the left column,** under "En su móvil", in every invite state, so the columns balance and the QR has its column to itself.
- **Names keep to two rows on every screen,** newest first. This also fixes the phone with 12 detectives, which scrolled.
- **Phone:** otherwise unchanged.
- Mockup: `docs/mockups/lead/briefing.html#step=3&invite=live&joined=3` (approved and built 2026-12-12, with the count-only update below).
- **Update: names dropped.** "Han entrado" shows only the count (large brass number), no names and no empty-state line. The count is a live status for screen readers and gives a short brass bump each time someone joins (off with reduced motion). Fits at every size and state checked.

## Revision 2026-12-12 (c): guide header and room chip

- **Guide header on laptop (from 761px):** the step bar sits on the true centre of the header at half the dialog's width (26rem max, 8px tall), in one row with "Cómo se juega" at the left and "Saltar"/close at the right. The header has even padding so the bar is exactly centred.
- **No "N de 5" on screen, laptop or phone:** the bar alone shows progress. The text stays for screen readers only.
- **Room chip, every desk section:** a pill (as today) with only the people icon and the number ("6"), no "en la mesa". Its accessible name and tooltip stay "6 en la mesa", and it still opens Sala. Only the Lead desk header has this chip; the Display and Detective screens don't show one.
- Mockups: `docs/mockups/lead/briefing.html` and the five `*-v3.html` desk mockups (approved and built 2026-12-12).
- **Sala's invite card on laptop (from 761px):** same approach as the guide. Generating a code shows the QR in the card itself, centred, with "Escanéalo con el móvil" / "Vale durante 10 minutos." and the copy button under a dashed perforation; no window opens. The hint and the "Invitación activa / Mostrar QR" row are hidden while the QR shows. Phones keep "Mostrar QR" and the window. Mockup: `docs/mockups/lead/sala-v3.html` (approved and built 2026-12-12).
