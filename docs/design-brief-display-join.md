# Design brief: Display join, "El resguardo"

Replaces the grey form panel on `/display/join`. Direction A, chosen on 2026-12-15 over B (the teletype) and C (the empty board).
- **Mockup:** `docs/mockups/display/conectar.html?v=a` (launch config `mockups`, port 5190). It works with arrows, Enter and digits; `04817352` is accepted. `&state=empty|partial|error|granted`, `&chrome=0` hides the review bar.
- **Theme:** `docs/noir-theme.md`. **Remote rules:** `docs/tv-remote.md`.

## 1. Job and audience
- **Who:** whoever sets up the shared screen, in a room with friends waiting: a TV with only a remote, or a laptop. The Lead is beside them with the code on a phone.
- **Job:** type 8 digits. Mode: Operate.
- **Success:** they see at a glance that the ticket on the phone and the ticket on the screen are the same thing, and type the code without help.

## 2. Direction
- **Thesis:** the screen holds the blank copy of the Lead's ticket, and the code is typed onto it. The Lead's `.stub`, this ticket and the arrival's teletype sheet are all the same file paper, so the three moments read as one.
- **Layout:** the sign-in's skeleton. Text sits on the desk with no panel; the object is beside it, with the keypad under it.
- **Focal moment:** the code is accepted and "Acceso concedido" is stamped on the ticket.

## 3. Scope
- **In:** `DisplayJoin.tsx` markup, the `.djoin` and `.pad` rules in `display.css`, `GRANTED_MS`, the entries in `noir-theme.md`, tests and screenshots.
- **Unchanged:**
  - All copy. "Válido para una pantalla" is the briefing's existing line, reused.
  - Paste, digit keys from any focus, auto-submit at 8 digits, the `#code=` link, and one request at a time.
  - The code is never logged or stored, and leaves the address bar as soon as it is read.
  - `useRemote` and `remoteKeys`: no new arrow handling.
  - The Detective's join, the sound question and the arrival.
- **Anti-goals:** a panel around the form, a label above the title, a second yellow action, idle animation, scenery beyond the ticket.

## 4. Layout
- **From 900px:** two columns, at most 64rem. "Kulprits" top left. Left: red rule, League Gothic title on two lines, the lead line. Right (31rem): ticket, message line, keypad.
- **Below 900px:** one column in the same order. No scrolling at 375×812; "Válido para una pantalla" is dropped.
- **Ticket:** `--c-file-paper`, `--c-manila-ink`, tilted -1deg, lifted. Vertical "Tablero" in `--c-stamp-ink` behind a dashed perforation with two notches. Then the "Código del tablero" header over a thin rule and eight mono slots, 4 + 4, each on an ink line. The next slot is tinted with a stamp-ink line.
- **Keypad:** rows 1–5 and 6–0, then Borrar and Entrar. Keys are `--c-raised`, 1px `--c-line`, bold mono. Two rows cost about the same remote travel as a 3×4 grid (2.1 presses between digits on average, against 1.9) and leave the height to the ticket.

## 5. Remote and focus
- **Changed on 2026-12-16:** the ticket is display only. It was one real input under the slots, and on a TV that input kept the remote's arrows and digits for the TV's own keyboard.
- Focus starts on the `1` key, and every enabled key is reachable. Nothing on the ticket takes focus or clicks.
- Wrong code: focus goes to Borrar, the code stays to be compared, and the next digit starts a new one. No network: focus goes to Entrar, so OK tries again.
- Focused key: the key turns to paper with ink text, inside a 0.22rem brass ring (rem, so it grows on a 4K TV). Entrar stays brass.

## 6. States
| State | Ticket | Message line | Entrar |
|---|---|---|---|
| Empty, partial | Next slot marked | Empty, its height kept | Dashed, disabled |
| Sending | Digits in place | Empty | "Entrando…", disabled |
| Wrong code, no network | Digits and lines in stamp ink | Icon and the existing text, `role="alert"` | Enabled |
| Accepted | Stamp lands top right, never over the digits (on a phone it covers the end of the header) | "Acceso concedido", `role="status"` | "Entrando…", disabled |

- **Motion:** a typed digit strikes in (140ms, `--t-fast`); the stamp lands (260ms). Transform and opacity only.
- **Reduced motion:** digits and stamp simply appear.
- **Accepted hold:** `GRANTED_MS` goes from 350 to 700 so the stamp can be read.

## 7. Constraints for the build
- TVs have weak graphics: no CSS filters, masks or blend modes on this screen. The Lead's `.stub` uses a mask and a drop-shadow filter, so draw the notches and shadow the mockup's way instead of reusing it.
- The slots and stamp are decorative (`aria-hidden`); a group labelled "Código del tablero" reads the digits out as they are typed, and the title its accessible name.
- Use tokens for every colour that has one.
- Tests to update:
  - `DisplayJoin.test.tsx`: read `.djoin__group` with `·` for empty slots, and `.is-granted` on `.djoin__field`. Empty slots now hold no text, and the stamp marks an accepted code.
  - `e2e/tv-remote.spec.ts`: both join cases must still pass; add one that types a whole code with arrows and OK.
- Docs to update in `noir-theme.md`: "Code slots (Display join)", the "Arrival (Display)" hold (350 ms, brass code), the typed-paper list, and the Detective's "Join follows the Display join pattern". The comment on `GRANTED_MS` in `DetectiveJoin.tsx` also says "as on the Display".
- Done when lint, build, tests, `react-review` and the remote check pass, and `npm run screenshots` is refreshed.

## 8. Not yet proven
- The mockup's arrows use a copy of the app's `nearest` rule. The real screen still needs the e2e check.
- Nothing has been tried on a real TV.
