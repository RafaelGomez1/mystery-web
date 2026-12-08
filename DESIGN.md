---
name: Mystery
description: A cooperative detective game played across a Lead's tablet, a shared wall Display and friends' phones, set on an evidence board under a night lamp.
colors:
  desk: "#0d0a07"
  surface: "#2a2118"
  raised: "#3a2e21"
  line: "#96805f"
  paper: "#f2e6cc"
  ink: "#2a2017"
  text: "#f3e9d6"
  text-muted: "#c4b698"
  brass: "#e0b95f"
  on-brass: "#1a1208"
  string: "#ff6b5e"
  string-solid: "#b8362c"
  ok: "#7fb38a"
  focus: "#f2c96d"
  cork: "#7a5a36"
  cork-deep: "#5b4125"
  postit: "#f3e2a0"
  polaroid: "#f6efdc"
  manila: "#d9bd87"
  manila-body: "#e6cf9f"
  string-board: "#d6453a"
typography:
  display:
    fontFamily: "Special Elite, Courier New, monospace"
    fontSize: "clamp(1.75rem, 1.3rem + 2vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 1.15
  headline:
    fontFamily: "Special Elite, Courier New, monospace"
    fontSize: "1.625rem"
    fontWeight: 400
    lineHeight: 1.15
  title:
    fontFamily: "Atkinson Hyperlegible, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.15
  body:
    fontFamily: "Atkinson Hyperlegible, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Atkinson Hyperlegible, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.55
  slip:
    fontFamily: "Caveat, Segoe Print, cursive"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "6px"
  md: "12px"
  lg: "20px"
spacing:
  s-1: "0.25rem"
  s-2: "0.5rem"
  s-3: "0.75rem"
  s-4: "1rem"
  s-5: "1.5rem"
  s-6: "2rem"
  s-7: "3rem"
  s-8: "4.5rem"
components:
  button-primary:
    backgroundColor: "{colors.brass}"
    textColor: "{colors.on-brass}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0.5rem 1.5rem"
    height: "2.75rem"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0.5rem 1.5rem"
    height: "2.75rem"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text-muted}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0.5rem 0.75rem"
    height: "2.75rem"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "1rem"
  card-compact:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "0.75rem"
  field-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "0.75rem"
    height: "2.75rem"
  polaroid:
    backgroundColor: "{colors.polaroid}"
    textColor: "{colors.ink}"
    rounded: "3px"
  slip:
    backgroundColor: "{colors.postit}"
    textColor: "{colors.ink}"
    typography: "{typography.slip}"
    padding: "0.75rem"
---

> **The noir reference is `docs/noir-theme.md`** (tokens, type, components, rules); it wins over this file's body for Lead and Display.
>
> **Lead surface supersedes the rest of this file.** The Lead (SignIn, Callback, CaseList, Desk) was redesigned as a dark-only *noir editorial* system in `src/styles/lead.css` (scoped under `.lead`), mockups in `docs/mockups/lead/`, plan in `docs/plan-lead-redesign.md`. Display was redone next (see **Surface Details, Display** below and `docs/design-brief.md`) and uses the same noir tokens through `:root.is-wall` in `tokens.css`. Detective still uses the legacy tokens described below until it is redone; delete the legacy tokens only then.
>
> Lead tokens: bg `#0f0f0f`, text `#d4d4d4`, muted `#a3a3a3`, meaningful borders `#6b6b6b`, decorative rule `#333`, single accent yellow `#e8c547` (ink `#0f0f0f`), alarm red `#ff2d2d` (text `#ff6a6a`), wine `#5c0a0a` / `#1d0b0b`. Type: League Gothic (uppercase display), Atkinson Hyperlegible (text), JetBrains Mono (labels, codes). Radius 2/4px, no shadows except dialogs. Signature move: unrevealed hints and the solution render as black "Sin revelar" redaction bars. One accent per screen; one primary action per panel. Desk: one tablist (Investigación, Evidencias, Tablero, Sala) as a fixed bottom bar on phone and a left rail from 1024px.
>
> **Display tokens (`:root.is-wall`):** the Lead palette plus objects on the desk: board felt `#1d1e1c` (edge `#2b2c2a`), post-it `#f1d964` (ink `#0f0f0f`), polaroid frame `#d8d8d5`, brass pin `#e8c547`, notebook sheet `#d4d4d4` with rule `rgb(15 15 15 / .16)`, phone metal `#2a2b2d`. League Gothic is the display voice, JetBrains Mono the label voice, Caveat only for handwritten notes. Colour is scarce: grays, yellow post-its, brass pins; red is the alarm only. Reuse the block for Detective by toggling the same class.
>
> `.impeccable/design.json` is stale: the Impeccable `document` engine could not run in the sandbox.

# Design System: Mystery

## Overview

**Creative North Star: "The Evidence Board"**

Mystery is one investigation spread across three surfaces: the Lead's tablet, the shared wall Display and each detective's phone. The Evidence Board is the metaphor that ties them together. Paper, photos and notes are pinned up, joined by red string, and lit by a single lamp. The dark brown desk is the room around the board. Cork, manila and paper are the objects in it. Text always sits on a solid paper or surface fill, never directly on cork, texture or ruled lines.

The system is tactile and calm. Controls are solid and legible, borders are visible, and nothing performs for its own sake. Depth comes mostly from tonal layering (desk, surface, raised, paper). Shadows are kept for objects that are physically lifted off the board, such as polaroids, slips and sheets. The Lead's screens are flat and square to the grid. Tilt, pins and stamps belong to the shared Display and the Detective notebook.

**Key Characteristics:**
- Dark "night desk" by default, with a light "daylight desk" that follows the OS or `data-theme`.
- One attention accent (string red) alongside one action accent (brass).
- Typewriter for titles and stamps, hand lettering only for non-essential slips, one hyperlegible sans for everything else.
- 44px minimum tap targets and a visible 3px focus ring everywhere, including TV remote navigation.
- Only the wall Display scales up for TV; Lead and Detective stay at 16px on any screen.

## Colors

A warm, low-light palette: brown-black desk, aged paper, brass for action, red string for urgency. Values below are the dark theme. The light theme remaps the same roles (desk becomes #e8dec6, surface #ffffff, brass #7a5a12, string #a82f26).

### Primary
- **Lamp Brass** (#e0b95f): primary actions, links, active tab marker, pins. The main call to action on a screen is the one brass-filled button; its text is Brass Ink (#1a1208).
- **Focus Amber** (#f2c96d): the 3px focus outline on every interactive element.

### Secondary
- **Red String** (#ff6b5e): attention and error text on dark surfaces. **Solid String** (#b8362c) fills stamps and alerts where white text sits on top. **Board String** (#d6453a) is the thin line joining notes to photos on the Display.

### Tertiary
- **Clerk Green** (#7fb38a): success and confirmed states (for example the member chip).

### Neutral
- **Night Desk** (#0d0a07): page background.
- **Case Surface** (#2a2118): cards, panels, inputs.
- **Raised Leather** (#3a2e21): raised controls and disabled primary fill.
- **Brass Line** (#96805f): borders and dividers, kept at 3:1 against surfaces so they stay visible.
- **Warm Cream** (#f3e9d6) and **Faded Cream** (#c4b698): body and secondary text.
- **Aged Paper** (#f2e6cc) with **Ink** (#2a2017): reading surfaces for the notebook, sheets and sign-in folder.
- **Cork** (#7a5a36, deep #5b4125): Display board backdrop only. **Post-it** (#f3e2a0), **Polaroid** (#f6efdc) and **Manila** (#d9bd87, body #e6cf9f) are the objects pinned to it.

### Named Rules
**The One Alarm Rule.** String red is the only attention color. It marks what needs the person's eyes (errors, new activity, a wrong accusation) and is never used for decoration.

**The Solid Surface Rule.** Text never sits on cork, grain or ruled lines. It sits on a solid surface, paper, slip or polaroid fill.

**The Not-Color-Alone Rule.** State is carried by shape and text as well as color (for example the active tab's ribbon plus bold label, the "Novedades" text twin beside a new dot).

## Typography

**Display Font:** Special Elite (with Courier New, monospace)
**Body Font:** Atkinson Hyperlegible (with system-ui, sans-serif)
**Hand Font:** Caveat (with Segoe Print, cursive), Display wall slips only

**Character:** A typewriter that fills in the case file, paired with a sans built for legibility. The typewriter gives the world its voice. Atkinson keeps everything actually read, such as notes, messages and controls, easy on a phone or across a room. All fonts are self-hosted, with Latin-extended coverage for Spanish.

### Hierarchy
- **Display** (Special Elite 400, fluid 1.75-2.5rem, 1.15): page and section titles, the brand.
- **Headline** (Special Elite 400, 1.625rem, 1.15): stamps, big code digits, polaroid names.
- **Title** (Atkinson 700, 1.25rem, 1.15): panel and card headings.
- **Body** (Atkinson 400, 1rem, 1.55): all reading text and UI text; Lead notes and messages included.
- **Label** (Atkinson, 0.8125rem, 1.55): tabs, counters, badges. Nothing is set smaller than 13px.
- **Slip** (Caveat, 1.25rem, 1.4): Display wall slips only, never required reading on its own.

### Named Rules
**The Typewriter Is a Title Rule.** Special Elite is for titles, stamps, the brand, polaroid names and large code digits. It is never used for long text or UI labels.

**The Words Twice Rule.** Anything set in handwriting also exists as plain text for assistive technology.

## Layout

A 4px base space scale (0.25 to 4.5rem) and content capped at 72rem on laptops and larger. Breakpoints follow content: phone is one column with bottom tabs; 768px and up adds a left rail; 1100px and up puts the stage-actions panel beside Case, Members and Phone with the Board full width below. The Detective notebook runs one column plus bottom tabs on phone and two columns (Case 3fr, Characters 2fr) from 768px. The portrait gallery is 2 columns on phone, 3 at 768px, 4 at 1100px.

The wall Display grows smoothly from laptop to TV: the root scales from 16px up to 28px at 1800px and 56px at 3000px (content capped at 60rem), with a 5vw and 5vh safe margin on TV. The board shrinks note and name size to fit (down to 0.8) and pages by character below that.

Safe-area insets are respected on all fixed bars.

## Elevation & Depth

Depth is tonal layering first: Night Desk, then Case Surface, then Raised Leather, with Aged Paper for reading sheets. Shadows are reserved for objects lifted off the board. Lead screens are flat and carry no rotation. Display and Detective objects (polaroids, slips, sheets) are lifted and may tilt.

### Shadow Vocabulary
- **Paper** (`0 1px 0 rgb(255 255 255 / 0.05) inset, 0 10px 30px rgb(0 0 0 / 0.5)`): sheets and large paper objects.
- **Lift** (`0 16px 40px rgb(0 0 0 / 0.55)`): objects raised above the board, such as takeovers and open cards.
- **Pin shadow** on polaroids and slips: small, tight, and darker than the paper shadow, so they read as pinned to cork.

### Named Rules
**The Lifted-Only Rule.** A shadow means "this object is physically off the surface". Panels, cards and inputs do not get one.

## Shapes

Soft but not rounded-off: 6px for compact cards, inputs and focus rings; 12px for buttons, cards and the folder; 20px for sheets and segmented bars. Polaroids and slips use near-square 3px corners so they read as real paper. Stamps are boxed in a thick border (6px radius) and rotated a few degrees. Borders are 1px Brass Line on cards and 2px on buttons, and are always visible.

## Components

### Buttons
- **Shape:** 12px radius, 44px minimum height, 2px border, bold sans label.
- **Primary:** Lamp Brass fill with Brass Ink text, 0.5rem by 1.5rem padding; brightens slightly on hover.
- **Secondary:** transparent with Brass Line border and cream text; border turns brass on hover.
- **Ghost:** muted text, underlined with a Brass Line underline, for tertiary actions.
- **Disabled:** dashed border, no fill, muted text.
- **Press:** moves 1px down; no other motion on controls.

### Cards / Containers
- **Card:** Case Surface fill, 1px Brass Line border, 12px radius, 1rem padding, no shadow.
- **Compact card:** same recipe at 6px radius and 0.75rem padding, for one row or item inside a group.
- Components add layout only; background, border, radius and padding come from these two recipes.

### Inputs / Fields
- **Style:** Case Surface fill, 1px Brass Line border, 6px radius, 44px minimum height, bold label above and muted hint below.
- **Hover:** border turns brass.
- **Focus:** the global 3px Focus Amber outline with 3px offset.

### Navigation
- **Phone:** bottom tab bar, two to five items with icon and label, 3.5rem tall plus safe area; the active tab shows a brass ribbon and bold label.
- **Tablet and up (Lead):** left rail.
- **Display:** a two-item segmented bar (Tablero, Pruebas), 44px high (72px on TV), d-pad aware.

### Polaroid and Pin (signature)
A portrait photo on a polaroid-cream card with a typewriter name in the strip, rotated within about two degrees (stable per character), hung from a brass pin. Notes hang under it on slips joined by a thin Board String line that draws when a note arrives.

### Stamp (signature)
A boxed, rotated typewriter word, such as WRONG in string red or CASE CLOSED in brass. Used for stage changes and outcomes. Under reduced motion it is simply shown.

### Sheets and Takeovers
Aged Paper sheets rise from the bottom on phone (drag handle, swipe or Close button) and centre as a modal from 768px. Takeovers fill the Display main area for six seconds and then the previous view returns.

## Motion

Fast 140ms (press), base 260ms (state), slow 640ms (lamp on, folder open), ease-out `cubic-bezier(.22,1,.36,1)`. Animate transform and opacity only. Under `prefers-reduced-motion` durations collapse to about 0 and the lamp is a still glow. Display: slip drop 360ms, string draw 640ms, buzz 600ms, takeover in 260ms.

## Voice

Spanish (Spain). Informal "tú" to the Lead, "vosotros" for the group. Short, calm, clerk tone: "Abre el expediente", "Algo ha fallado. Inténtalo de nuevo." Status panels (loading, error, empty) speak in the same voice.

## Surface Details

### Display (shared wall): "the desk"
A noir desk seen from above, lit by one lamp at the top left. Spec: `docs/plan.md`, `docs/design-brief.md`.
- **Question strip:** one slim bar across the top. Stage chip (brass outline), stage title in League Gothic, hints chip, then the question in the sans, wrapping to two or three lines and stepping down in size with length (`promptSize`), never truncated. Lamp, detectives badge, sound control and the Tablero/Pruebas switch sit in a small cluster on the right.
- **Board:** charcoal felt with faint grain, no cork, no strings. Every case character is a polaroid (gray frame, League Gothic caption) hung by a brass pin, scattered by a deterministic seeded layout (`deskLayout.ts`: staggered cells, jitter, tilt of up to 3 degrees); never a grid and never reshuffled when a note changes. One yellow post-it per note, fanned beside its photo in a stable slot, newest on top when crowded; no paging, content shrinks to a floor and then overlaps. OK on a photo opens that character full size over a dimmed desk.
- **Notebook:** general notes on ruled sheet paper, one paragraph per note, Caveat ink. It flips to the page of the latest change and keeps older pages one press away.
- **Wastebasket:** a top-down bin in the corner of the board, the target of removed notes. The only prop.
- **Note choreography (live events only):** a new post-it drops, is written letter by letter with a pen sound, and is pinned; an edited one lifts, the old words are crossed out and the new ones written; a removed one is unpinned, crumpled and thrown into the bin in an arc, and the others stay put. In the notebook, paragraphs write in, are scribbled out, and the rest slide up. Bursts are queued and speed up past four waiting. Reloads, reconnects and replays place everything at once. Under reduced motion changes are simple fades. Handwriting is also present as plain text for assistive technology, and each change is announced once.
- **Handwriting exception:** Caveat is allowed for post-it and notebook text only, set large (at least 0.8rem at the wall root, 1.15rem for short notes); it is never used for controls or labels.
- **Phone:** a generic modern smartphone lying on the desk (dark metal frame, rounded screen, punch-hole, real clock, tilt of a few degrees), lock screen then home screen with Messages and Calls. A message shows a banner and an unread badge, then opens its thread by itself; a call jumps to the incoming-call screen (rings about 20 s; Responder plays the recording, otherwise it becomes missed and stays playable from Calls). It buzzes (a transform shake plus `navigator.vibrate` where available), returns home after 30 s idle, and is usable by mouse, touch and d-pad (`P` focuses it). On narrow screens it becomes a floating button that expands. No brand marks and no copied OS chrome.
- **Sound:** every cue is synthesized with Web Audio (pen, pin, paper, wax, stamp, crumple, toss, message tone, ringtone); there are no audio files. Mute, volume and the unlock gate are unchanged.
- **Takeover:** full main-area sheet for a hint or the solution, 6s or longer for long text; it silences a ringing phone while it is up. Accusations never take over: they use the accusation view below.
- **Accusation view (third nav tab, key 3, only once the Lead has started the accusation):** the suspects as polaroids in a grid on the felt (`AccusationGrid`, `src/styles/accusation.css`), three attempt pips above. It is the wall's resting view from then on (also after idling) and every accusation event pulls the wall onto it with no input hold-back. A wrong guess greys the portrait and an INOCENTE stamp lands on it (greyscale and stamp stay on reload; only the fresh one animates), with the synthesized `wrong` cue. A solved case lifts the culprit with a brass outline and a CULPABLE stamp, dims the others, stamps CASO RESUELTO and tells the walkthrough (`stage.solution`) with the `solved` fanfare; it is persistent. An exhausted case dims everyone, rings the culprit in string red (read from `GET .../culprit`, display seat only) and tells the walkthrough with no fanfare. Evidences and the board stay one tap away for rethinking. Reduced motion: every state is in place with a 300ms fade.
- **Scale:** layout is in rem on the wall root (16px up to 28px at 1800px and 56px at 3000px), so the desk keeps its proportions from laptop to TV.

### Detective (phone, read-only)
- **Notebook page:** `--c-paper` surface, ink text (13:1), faint ruled lines only as a background under a solid paper fill. 6px radius, paper shadow.
- **Bottom tabs** (Caso, Personajes): 56px tall, icon and label, safe-area padding; the active tab shows a brass ribbon and bold label.
- **New dot:** 10px string-red dot with a text twin ("Novedades") for screen readers; appears on an inactive tab when a stage or hint changed, clears when the tab opens. Announce a full phrase politely and do not move focus.
- **Character card:** bottom sheet on phone (transform rise, drag handle, swipe-down, Esc and Close button), centered modal from 768px. The backdrop dims, never blurs.
- **Outcome sheet:** full-screen paper with a large rubber stamp (FALSO in string red, CASO RESUELTO in brass), the accused portrait and a text line. Auto-dismisses after 6s, has a Close button and buzzes the phone once (`navigator.vibrate`). A character the room has ruled out is greyed with a DESCARTADO tag in the Characters tab (live events only; the API does not tell a detective).
- No sound: no mute control or unlock gate in this tree.

### Surfaces and naming
- Two surface recipes in `components.css`: a card (`.card`, `.invite`, `.hint-row`, `.code-card`, `.case-card`) and a compact card (`.card--compact`, `.member`, `.note`). Components add layout only; they never set their own background, border, radius or padding.
- One name, one meaning: Lead page = `.lead-page*`; Detective notebook page = `.nb*`. Stylesheets are global, so a new class must be unique across `base`, `components`, `pages`, `display` and `detective`.

## Do's and Don'ts

### Do:
- **Do** keep one brass-filled primary action per screen.
- **Do** put all reading text on a solid surface (Case Surface, Aged Paper, slip or polaroid).
- **Do** keep 44px minimum tap targets, 8px apart, and the 3px focus ring.
- **Do** carry state with shape and text as well as color.
- **Do** animate only transform and opacity, and collapse durations under `prefers-reduced-motion`.
- **Do** keep Lead screens flat and square; reserve tilt, pins and stamps for Display and Detective.
- **Do** use the clerk voice for copy: short, calm, informal "tú".

### Don't:
- **Don't** put text directly on cork or ruled lines.
- **Don't** use red string for anything but attention.
- **Don't** set Special Elite in long text or on UI labels.
- **Don't** add shadows to ordinary cards, panels or inputs.
- **Don't** set any text below 13px, or scale the Lead and Detective type with screen size.
- **Don't** use emoji as icons; use inline SVG with a 1.75px stroke.
- **Don't** introduce a new colour, radius or shadow outside this vocabulary without updating this file.

## Icon buttons and help (Lead, Display)
- **Icon family:** Lucide, 1.75px stroke, via `src/components/Icons.tsx`. Decorative; the button carries the name.
- **IconButton:** 44px minimum target, name via `aria-label`, tooltip on hover, keyboard focus and touch long-press. Variants: ghost (default), secondary, primary (brass), danger (string red, Abandon only). Words stay on the one brass primary per screen and on "Revelar la solución".
- **HelpTip:** a "?" button that opens one-time instructions in a note popover; Esc or an outside tap closes it. Consequence text lives in confirmation dialogs, never inline.
- **Display:** glyphs size in rem on the wall root; the active view shows its label, the rest are icon + key.

