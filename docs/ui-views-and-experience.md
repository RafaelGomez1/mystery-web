# Mystery UI: views and experience (v0.1)

Third input to the UI project, next to `docs/ui-product-definition.md` (contract: auth, endpoints, scopes, events) and
`docs/ui-gaps-and-frontend-plan.md` (decisions and gaps). This document says how the three views look, feel and behave.
It names operations and events but does not restate payloads: the contract lives in the product definition and in
`src/main/resources/static/openapi.yaml`. Everything here about layout, art and sound is a proposal.

## 1. Principles

1. **Every pixel is part of the case.** The UI is a detective's desk, not a dashboard. Icons, panels, transitions, sounds and
   empty states all belong to the mystery theme. A generic spinner, toast or modal is a bug.
2. **One game, three seats.** Display is the room's shared wall, the Lead is the game master's desk, the Detective is a
   field notebook. They share components and the theme but never the layout.
3. **Read the room.** The Display is read from across a room, the Lead is used with one hand while talking, the Detective
   is glanced at between conversations. Design for those moments.
4. **Every device class is first class.** TV, laptop, tablet and phone all work for every view (section 4). No view is
   "desktop only" or "mobile only".
5. **The server is the source of truth.** Events only say "something changed"; the UI re-reads (product definition,
   section 5). Animations are decoration on top of state that is already correct.

## 2. Atmosphere

### 2.1 Visual language

- **Materials:** cork board, aged paper, manila case folders, polaroids, index cards, red string, brass pins, wax seals, a
  desk lamp pool of light, subtle film grain and vignette. Dark, warm palette: night-desk browns and blacks, paper cream,
  string red, brass gold. One accent color for "needs your attention".
- **Typography:** a typewriter face for evidence and system labels, a handwriting face for notes and post-its, a legible
  sans-serif for long reading. Handwriting is never used for text a player must read quickly or in a long block.
- **Icons:** a single custom set in the theme (magnifying glass, fingerprint, key, footprint, case file, bullet casing,
  telephone, evidence bag, badge, pin, string, lock). Standard UI icons (close, menu) are re-drawn in the same style.
- **Empty and loading states in character:** "No leads yet", a typewriter cursor, a lamp flickering on. Errors read like
  a case clerk: short, calm, stable (the copy per error `code` comes from the product definition, section 7).
- **Contrast beats texture.** Paper and cork textures never sit under body text without a solid or near-solid surface.

### 2.2 Animation language

| Moment | Motion |
|---|---|
| Note or photo arrives on the board | Drops from above, lands with a small bounce, pin pushes in |
| A link between items (post-it to a character) | Red string draws from pin to pin |
| New evidence | Slides out of an envelope onto the desk |
| Stage unlocked | A new case-file page is turned over; the stage number is stamped |
| Hint revealed | Sealed note, wax seal cracks, text types in |
| Solution revealed | Folder opens, page lifts out |
| Phone message | Handset buzzes, message bubble types in |
| Incoming call | Handset rings and shakes, glowing ring |
| Wrong accusation | Red "WRONG" stamp, a short shake |
| Case solved | Culprit photo pinned center, string snaps to it, "CASE CLOSED" stamp |
| Investigation abandoned | Lamp goes out |

Rules:
- Events with `replayed: true` update state silently with no animation and no sound (product definition, section 5).
- Honor `prefers-reduced-motion`: replace movement with a short fade; keep the stamp as a still image.
- Animations are short (under 1.2 s), never block interaction, and never delay a state that is already readable.
- A TV or low-power device gets a "lite" mode (fewer particles, no grain animation). Pick it from a measured frame rate,
  not from a user agent string.

### 2.3 Sound design

Sound is part of the experience, not an extra. Every cue is short, in-world and mixable.

| Layer | Examples | Plays on |
|---|---|---|
| Ambience (optional, loops quietly) | Rain on a window, clock tick, distant sirens | Display, off by default on phones |
| Event cues | Pin push, paper slide, wax crack, typewriter keys, stamp thud, phone buzz, phone ring | The events in section 10 |
| Voice | Voice notes and call recordings from the case (`audioUrl`) | Phone view, on tap or, on the Display, when received |
| Outcome stingers | Low sting for a wrong accusation, resolved chord for solved | Accusation events |

Rules:
- **Browsers block autoplay.** The Display ends its join step with a full-screen "Tap to turn the sound on" (any key or
  remote button on TV). The Lead and Detective unlock audio on their first tap. Until then the UI is silent and shows a
  small muted-speaker icon.
- Master mute and per-layer volume (ambience, cues, voice) on every view, remembered per device.
- Voice audio from the case always has a visible transport (play, pause, progress) and, when the case provides it, a
  transcript. A call recording that cannot play shows the caller and a retry.
- Never rely on sound alone: every cue has a visual twin. A muted TV loses nothing but mood.
- `audioUrl` is signed and valid for 4 hours; refetch the phone read on a playback error.

## 3. Features common to every view

### 3.1 Active stage bar (always visible)

The current stage question is visible at all times, on every view, on every device.

- Content: stage number and total ("Stage 3 of 7"), stage title, and the challenge text from `currentStage`.
- **The final stage has no text.** Its challenge is `culpritSelection`, with no question to show. The bar then shows a
  fixed in-world prompt ("Who did it?"). The wording is UI copy, not API data.
- Placement: pinned to the top on phone and tablet portrait, a left or top ribbon on laptop, a large top band on TV. It
  collapses to one line on small screens and expands on tap, but the stage number and the first line stay on screen.
- It updates on `stage.unlocked` and on every (re)connect from the investigation state read.
- When the investigation is `FINISHED` or abandoned the bar becomes the closing banner of that state.

### 3.2 Evidences

- A dedicated Evidences section (a tab, a drawer or a panel, by device) showing the evidences of the **current stage**.
- A toggle "Earlier stages" lists the evidences of previous stages, grouped by `stageNumber`. The API returns every stage up
  to the current one, so this needs no extra call.
- Each evidence is a card (name, thumbnail) that opens a viewer: pinch-zoom and pan on touch, wheel and drag on laptop,
  full-screen with a back key on TV. The document is an image from `documentUrl`.
- New evidences arrive on `stage.unlocked`: refetch, then animate the new cards in (section 2.2).
- A signed URL that fails to load triggers one refetch before showing a broken-document placeholder.

### 3.3 Hints indicator

A visible place that says how many hints the current stage has given.

| View | What it shows | Source |
|---|---|---|
| Lead and Display | "Hints: n of m revealed" for the current stage, plus the revealed hint texts. The Lead also sees the unrevealed ones (section 5.2). | `currentStage.hints[]` |
| Detective | "n hint(s) revealed" and the revealed texts. A detective cannot know the total. | `currentStage.hints[]`, revealed ones only |

- It updates on `stage.hintRevealed` (the event carries `hintNumber`) by re-reading the investigation state.
- A newly revealed hint breaks the seal with the wax animation and cue.
- Never show an unrevealed hint to a Detective, and never imply a total they cannot know. With no revealed hint the
  Detective sees "No hints revealed yet".

### 3.4 Always-present chrome

- **Connection state:** a small in-theme indicator (lamp lit, flickering while reconnecting, out when disconnected) tied to
  the SSE state.
- **Sound control:** mute and volume (section 2.3).
- **End and error states:** finished, abandoned (`investigation.canceled` or a `401` on a seat read) and "this display was
  replaced" each have their own full-view state in character. The stream closes on `investigation.ended` and
  `investigation.canceled`; the UI does not reconnect.

## 4. Device classes

Every view is designed for all four. The same component tree adapts; the interaction model changes.

| Class | Viewport | Input | Design rules |
|---|---|---|---|
| **TV** | 1920x1080 and 3840x2160, read from 3 m | None, or a remote (d-pad, back, OK) | 10-foot UI: body text 28 px or larger at 1080p, safe margins of 5 percent for overscan, no hover, no scrolling for the main view, auto-advancing panels, every control reachable by focus with a visible ring |
| **Laptop** | 1280 to 1920 wide | Pointer and keyboard | Multi-panel layouts, hover and focus states, keyboard shortcuts, resizable panels |
| **Tablet** | 768 to 1180 wide, both orientations | Touch | Two-column layouts, touch targets 44 px or larger, drawers instead of hover |
| **Phone** | 360 to 430 wide, portrait first | Touch, one hand | One column, bottom navigation within thumb reach, safe-area insets, sheets instead of modals |

Rules for all of them:
- Fluid layout from container size, not device sniffing. Breakpoints are content-driven; the table above is the test matrix.
- Touch targets 44 px or larger and 8 px apart; no interaction needs hover; no interaction needs a right click.
- Layouts survive rotation without losing state, and long text never overflows or hides behind a notch or the on-screen keyboard.
- Text scales with the user's system setting up to 200 percent without clipping.
- TV and large screens: nothing important in the outer 5 percent; avoid pure white fills (they glare in a dark room).
- Test matrix before release: a 1080p TV browser, a 4K TV browser, a 13-inch laptop, an iPad, a small Android phone, a
  large iPhone, each in light and low-power conditions.
- Performance budget on the lowest TV hardware: a steady 30 fps in lite mode, the first view usable in 3 s on a warm cache.

## 5. Lead view

The game master's desk. Used mostly on phone or tablet, fully supported on laptop and TV.

### 5.1 Sections

| Section | What it holds |
|---|---|
| **Case stage** | The active stage bar, evidences, hints indicator (section 3) |
| **Actions** | Investigation controls (5.2) |
| **Board** | Create, edit and delete notes (5.3) |
| **Members** | Everyone in the investigation, with remove (5.4) |
| **Phone** | The investigation phone, read-only, same as the Display (section 7.4) |

On phone the sections are bottom-navigation tabs with **Actions** first; on tablet and laptop the stage bar stays on top and
the sections sit in a left rail or side-by-side panels; on TV the Lead is read-only friendly (large type, focus ring) but
actions are expected on a touch device.

### 5.2 Investigation actions

| Action | Rule | API |
|---|---|---|
| Create investigation | From the case list: pick a case, start. Shows the display code large, with the join link and a QR. If one is ongoing for that case it is resumed, and the UI says so ("Continue" and "Start" stay distinct). | `searchCases`, `createInvestigation` |
| Issue invite code | Shows the code, a QR and a 10-minute countdown. Each tap issues a new code; older ones stay valid until they expire. | `issueInviteCode` |
| Reveal hint | Lists every hint of the stage, revealed or not. Only the next one in order is enabled. The unrevealed text is visible to the Lead. | `revealHint` |
| Reveal stage solution | Enabled while `solutionRevealed` is false. Confirms first. | `revealSolution` |
| Unlock next stage | Enabled once the solution is revealed and the stage is not the last. | `unlockNextStage` |
| Select a culprit | Enabled only on the final stage. A grid of character portraits; choose, confirm, send. Shows the attempts left (3 down to 0). | `solveInvestigation` |
| Abandon | Always available, behind a confirmation that says the progress is lost. | `abandonInvestigation` |

- The accusation result comes only as an event (`accusation.failed`, `accusation.attemptsExhausted`, `accusation.succeeded`);
  the Lead sees the stamp animation and the attempts left, and can retry until three wrong accusations.
- Disable (not hide) an action the token lacks a scope for, with a plain reason, using the scopes in the product definition.
- Every action shows a pending state and is safe to retry where the contract says it is idempotent.
- Destructive or irreversible actions (abandon, reveal solution, remove member, send accusation) always confirm, in character.

### 5.3 Board editing

- The Lead edits the same board the Display shows (section 7.1): general notes and notes per character.
- Create: a "new note" action with the text (1 to 500 characters), and an optional character. The client generates the note id.
- Edit and delete from the note itself (tap, then edit or delete; on laptop also inline and with a key).
- The Lead gets no board events: re-read the board after each of its own writes. The 50-note limit (`BOARD_FULL`) is shown
  as a counter before it blocks the Lead.
- Mini preview of the pinboard so the Lead sees what the Display shows.

### 5.4 Members

- Shows the Lead, the Display and every detective with the assigned name and `registeredAt`.
- Remove a member with a confirmation. The removed member loses the stream within about 5 seconds.
- Updates on `member.joined` and `member.removed` by re-reading the list.
- The Lead also sees a **count of detectives in the investigation, including the Lead**, as on the Display.

### 5.5 Lobby and guidance

- Before the first stage the Lead sees a lobby: the display code (big), the invite code with QR and countdown, and the live
  member list.
- Because one browser holds one seat per investigation, the lobby guides the Lead to open the Display on **another
  device** (product definition, section 2).

## 6. Detective view

The field notebook. Phone first, read-only, quiet.

- **Sections:** Case (stage, challenge, revealed hints, evidences) and Characters. Two bottom tabs on phone, with a ribbon
  bookmark on the active one and a "new" dot on Case when a stage or hint changes while it is not open. From 768px both
  sections sit side by side with no navigation.
- **No phone and no sound.** The in-game phone is a Display feature; the Detective has no audio, mute control or unlock gate.
- **Characters:** a gallery of portraits and names, so detectives can see who is involved. Tapping a portrait opens a
  larger card. No accusation controls, ever.
- **Evidences and hints:** as in section 3, with only revealed hints.
- **Identity:** the assigned detective name is shown in the header. A page refresh restores the seat from storage and
  never registers again (product definition, section 7).
- **Joining:** the join link carries the invite code in the fragment; a manual entry field is the fallback. One generic
  error for every failed join.
- The Detective sees neither the board, the unrevealed hints nor the solution.
- Optional later: private notes kept on the device and never sent to the server.

## 7. Display view

The shared wall. Anonymous, read-only, no controls. It is the main screen of the room.

### 7.1 Main view: the evidence board

The default and primary view is a classic investigation board.

- A cork board filling the screen.
- **Characters** pinned as photographs: each portrait from `imageUrl`, a name label, slightly rotated. Each character is
  one column, in a fixed order so columns never reshuffle.
- **Per-character notes** are post-its stacked **under** that character's photo (not a separate section), with a short
  decorative red string from the pin to the photo.
- **General notes** are on one separate, larger piece of paper pinned in a prominent spot.
- Data: merge the characters read with the board read by `characterId`. The board lists only characters that already have
  a note, so characters without notes still appear as bare photos. Names on the board come from the board; portraits come
  from the characters read.
- Live updates: `board.noteAdded`, `board.noteEdited` and `board.noteRemoved` animate the note, then the UI re-reads the
  board (section 2.2).
- **Density:** with many notes, the board scales text and spreads notes; if still too dense it pages through character
  clusters on a timer and highlights the one that just changed. On TV nothing needs scrolling.
- A stale layout must not jump: positions are stable per note id, new notes find free space.

### 7.2 Evidences

A switchable view of the current stage's evidences (section 3.2), not an interrupt. The controller switches between
Board and Evidences (d-pad left/right, `1`/`2`, click or touch) and the Display returns to the Board after 60 s idle
(paused while an evidence is open). A new stage or evidence shows the Evidences view for about 6 s; no switch happens
on replayed events or within 10 s of controller input.

### 7.3 Members count

A fixed badge shows how many detectives are in the investigation, **including the Lead**: a Lead plus the detectives from
`searchMembers`. The Display seat itself is not counted. It updates on `member.joined` and `member.removed`. "In" means
registered; the API has no presence, so the badge never claims someone is online.

### 7.4 Investigation phone

The in-game phone, as a **permanent dock** on the right (about a quarter of the width on TV and laptop; collapsible on
tablet; a bottom tab on phone-size screens).

- Messages and calls come from `phone.messageReceived` and `phone.callReceived`: re-read `/phone?after=<last number held>`.
- A message shows the sender (a known character name or the unknown label) and the content (text or voice note). A call
  shows the caller and plays the recording from `audioUrl`.
- **Incoming events buzz or ring in place** in the dock. Audio playback and a grow-on-incoming interrupt are a later
  slice. A missed or replayed entry only joins the list, silently.
- History is a scrollable list, newest first and highlighted, with a transcript when the case provides it.
- Dedupe on the phone entry and not on the SSE event (product definition, section 5).
- Image messages have no URL yet (post-beta); beta cases must not use them.

### 7.5 Stage, hints and solution

- The stage bar (section 3.1) is always on.
- The hints indicator (section 3.3) is shown with the revealed hint texts; a new hint takes over the screen for a moment.
- On `stage.solutionRevealed` the solution appears as a folder opening, readable from a distance.

### 7.6 Accusation and end

- `accusation.failed`: "WRONG" stamp on the accused character's photo and the attempts left.
- `accusation.attemptsExhausted`: the last wrong accusation, followed by the culprit and the walkthrough (the culprit read).
- `accusation.succeeded`: the culprit's photo pinned center, the string snaps, "CASE CLOSED".
- After `investigation.ended` the stream closes and the end screen stays, without reconnecting.

### 7.7 Join and sound

- Join: an 8-digit display code entry that works with a TV remote (large digits, d-pad grid) as well as keyboard and touch.
- The last step is the sound unlock (section 2.3).

## 8. Navigation and layout per view and device

| View | Phone | Tablet | Laptop | TV |
|---|---|---|---|---|
| Lead | Bottom tabs: Actions, Case, Board, Members, Phone | Left rail, two panels | Three panels: actions, board, members, stage bar on top | Read-friendly layout, focusable controls |
| Display | Board and Evidences switcher, phone as a bottom tab | Board, collapsible phone dock | Board with a permanent phone dock | Full-screen board, permanent phone dock, paged characters when dense |
| Detective | Bottom tabs: Case, Characters | Case and Characters side by side, no nav | Case and Characters side by side, no nav | Large single column |

## 9. Accessibility

- Contrast of 4.5:1 or better for text, 3:1 for icons, on every texture.
- Visible focus ring everywhere; a logical focus order; every action reachable with keyboard and with a TV remote.
- Every sound cue has a visual twin; voice content has a transcript when the case provides one.
- Screen-reader names for icons, live regions for new messages and hints, a "polite" announcement of stage changes.
- Reduced motion (section 2.2), text scaling, and no information carried by color alone (the "wrong" stamp has a label).
- Flashing is limited to fewer than 3 flashes per second.

## 10. Event to feedback map

| Event | Display | Lead | Detective |
|---|---|---|---|
| `stage.unlocked` | Page-turn, new evidence envelope, stage stamp | Stage bar updates, evidences refresh | Stage bar updates, evidences refresh |
| `stage.hintRevealed` | Wax seal, text types in | Hint row turns revealed | Hint count and text appear |
| `stage.solutionRevealed` | Folder opens | Solution shown, unlock enabled | Nothing |
| `phone.messageReceived` | Handset buzz, message slides in | Phone tab badge | Nothing (no phone) |
| `phone.callReceived` | Ring, call panel | Phone tab badge | Nothing (no phone) |
| `board.noteAdded`, `board.noteEdited`, `board.noteRemoved` | Pin, string, paper animations | None (re-reads after own writes) | Not available |
| `member.joined`, `member.removed` | Count badge updates | Members list refreshes | Not available |
| `accusation.failed` | Wrong stamp, attempts left | Wrong stamp, attempts left, retry | Wrong stamp |
| `accusation.attemptsExhausted` | Wrong stamp, then culprit | Last attempt used | Wrong stamp |
| `accusation.succeeded` | Case closed | Case closed | Case closed |
| `investigation.ended` | End screen, stream closed | End screen, stream closed | End screen, stream closed |
| `investigation.canceled` | Lamp out, abandoned screen | Abandoned screen | Abandoned screen |

`replayed: true` events update state with no animation and no sound.

## 11. Open questions

1. **Sound assets and ambience:** who supplies them, and is ambience on by default on the Display?
2. **Join link delivery:** QR on the Lead screen, a typed URL, or both (product definition, section 10)?
3. **TV target:** a TV browser, a Chromecast tab or a laptop on HDMI? This sets the input model for the Display.
4. **Language:** English only for beta?
5. **Detective hint total:** decided, detectives see revealed hints only. Revisit only if the product wants a total shown to them.
