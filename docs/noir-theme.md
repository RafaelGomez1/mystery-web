# Noir theme

The reference for the dark "noir editorial" look used by every surface: the **Lead**, the **Display** (wall) and the **Detective** (phone). Read it before building or restyling any screen. `DESIGN.md` is only a pointer to this file.

## Where it lives

| Surface | Scope | Source |
|---|---|---|
| Tokens (all surfaces) | `:root` | `src/styles/tokens.css` |
| Shared controls | global | `src/styles/components.css`, `pages.css` |
| Lead | `.lead` class on the screen root | `src/styles/lead.css` (layouts only) |
| Display | `:root.is-wall`, added by `useWallRoot` (scales type for the wall) | `src/styles/display.css`, `phone.css`, `accusation.css` |
| Detective | `.detective`, `.djoin-d`, `.ccard`, `.outcome` | `src/styles/detective.css` |

The noir values are the global defaults for the token names (`--c-*`, `--font-*`, `--r-*`, `--shadow-*`), so every shared piece (buttons, fields, notices, dialogs, status panels) is noir with no per-surface override. **Use the tokens, never the hex values**, and put new surface rules in that surface's file.

## Principles

- **Dark only.** No light scheme anywhere (`color-scheme: dark`, no `data-theme`).
- **One accent per screen.** Yellow is the only colour that asks for an action. Red is the alarm, and marks the hardest difficulty (Difícil); nothing else.
- **One primary action per panel.** Everything else is secondary (bordered, no fill).
- **Flat.** No shadows except on dialogs and lifted objects. Depth comes from the surface steps below and from 1px borders.
- **Editorial type.** Big uppercase League Gothic titles, small uppercase mono labels, plain Atkinson for reading.
- **Text on solid surfaces.** Never on a texture or an image.
- **Small text stays readable.** Body at least 16px, nothing under 12px (`--fs-xs` is 13px).

## Colour

| Token | Value | Use |
|---|---|---|
| `--c-desk` | `#0f0f0f` | page background, text on yellow (`--c-on-brass`, `--c-ink`) |
| `--c-surface` | `#171717` | panels, cards, dialogs, inputs |
| `--c-raised` | `#202020` | one step above a surface (keys, menus) |
| `--c-line` | `#6b6b6b` | borders that matter (3:1 on desk and surface) |
| `--c-rule` | `#333333` | decorative dividers only |
| `--c-text` | `#d4d4d4` | body text (also `--c-paper`) |
| `--c-text-muted` | `#a3a3a3` | secondary text, labels |
| `--c-brass` | `#e8c547` | the action accent, focus ring (`--c-focus`), pins |
| `--c-redact` | `#000` | redaction bars (sealed hints) |
| `--c-line-lit` | `#8a8a8a` | borders under a lamp glow, where `--c-line` would drop under 3:1: secondary buttons inside `.lead-room`, the Display join's keys |
| `--c-string` / `--c-string-solid` | `#ff6a6a` / `#ff2d2d` | alarm text / alarm fills and borders |
| `--c-wine`, `--c-wine-bg` | `#5c0a0a`, `#1d0b0b` | wrong or rejected states (Lead) |

Typed paper (Display arrival sheet, the name card on the finale's cell door, the Lead's display-code ticket and its blank copy on the Display join): ink `--c-manila-ink` `#1d160c`, sheet `--c-file-paper` `#ece6d6`, stamp ink `--c-stamp-ink` `#a3221b`.

Sign-in record card (`PrintCard`, a desk object): card `#ece5d3` with ink `#2a2a28`, muted `#5a5850` and rules at 28% ink, print ink `#1c1a17`, comparison marks `#8f6400`, the older card `#c9c1ad` darkened, clip brass `#c9a14a` to `#f0d68a`, stamp in `--c-stamp-ink`. Like the Display's objects, it may carry paper grain, tilt, a lifted shadow and a stamp; panels and dialogs never do.

Display only, objects on the desk: board felt `#1d1e1c` (edge `#2b2c2a`), post-it `#f1d964` with ink `#0f0f0f`, polaroid frame `#d8d8d5`, notebook sheet `#d4d4d4`, phone metal `#2a2b2d`. Barrier tape (Display moments and the Detective strip): yellow `#f2c230`, adhesive side `#b98e14`, black edge bands and print in `--c-ink`; it is an object colour, never an action, so it does not count against the one yellow action. Caveat is the handwriting font and is used only on post-its and the notebook.

## Type

| Role | Font | Recipe |
|---|---|---|
| Display title | League Gothic (`--font-display`) | uppercase, `line-height` 0.95 to 1, `letter-spacing` 0.01em; Lead `.display` is `clamp(3rem, 12vw, 4rem)`, panel and status titles 2rem, dialog titles 2rem |
| Label | JetBrains Mono (`--font-mono`) | `--fs-xs`, uppercase, `letter-spacing` 0.04em, `--c-text-muted` (`.label`) |
| Code, numbers | JetBrains Mono | bold, tabular figures; display codes in slots |
| Text | Atkinson Hyperlegible (`--font-sans`) | 1rem minimum, `text-wrap: pretty`, `overflow-wrap: break-word` |
| Panel heading | Atkinson 700 | 1.25rem (`.title`) |

`--font-typewriter` is aliased to League Gothic inside both scopes, so legacy "typewriter" classes still render in the noir face; still add `text-transform: uppercase` for titles.

## Shape, space, elevation

- Radius: `--r-sm` 2px (chips, small controls), `--r-md` 4px (panels, buttons, inputs, dialogs), `--r-lg` is also 4px here. Nothing rounder, no pills, except the Google sign-in button (see Buttons) and round avatars.
- Borders: 1px `--c-line` on panels, inputs and dialogs; 2px on buttons.
- Space: the `--s-1` to `--s-8` scale (0.25rem to 4.5rem). Tap targets are at least `--tap` (44px).
- Shadow: `--shadow-paper` is `none`. `--shadow-lift` (`0 16px 40px rgb(0 0 0 / 0.6)`) is only for **dialogs** and objects that are physically lifted (Display takeover sheet, polaroids, post-its). Panels, cards, inputs and status panels get none.
- Backdrop behind dialogs: `rgb(5 5 5 / 0.8)`; the sound gate uses `rgb(15 15 15 / 0.96)`.
- Motion: transform and opacity only, 140ms press, 260ms state, 640ms slow, `cubic-bezier(.22,1,.36,1)`. Under `prefers-reduced-motion` durations collapse to about 0 and nothing loops. The one allowed loop is the fingerprint loader's scan line (every full-screen loader, and the identity check while comparing), and only when motion is allowed.

## Components

**Desk backdrop (`.lead-room`).** Sign in, the case list and every Lead `StatusPanel` sit on the same static backdrop: the faint brass stripes plus one lamp spot at the top right, both fixed and behind the content (`z-index: -1`). Text never sits on it directly. A nested `.lead-room` draws nothing, so a status panel inside the case list does not double it.

**Fingerprint record card (sign in).** The sign-in sits straight on the desk backdrop, with no panel: the red rule, the League Gothic "Identifíquese", the muted "Solo personal autorizado.", the full-width Google button and any note (full `--c-string-solid` border, `role="alert"`). Beside it from 820px, and above it on a phone (as in acceso v3), lies one desk object, `PrintCard`: a cream record card tilted 2° on an older card, with a "Ficha dactilar" header, ruled fields (Nombre redacted, Mano: Derecha), a ruled "Índice D." box with the Lead's print inked in (the identity check's seeded whorl), a brass clip and a worn "Sin cotejar" stamp. Arrival, once (about 1.6s): the card lands, the clip snaps on, the print is rolled on from the core outward, the stamp thuds, while the text rises in. Idle: nothing moves; hovering or focusing the button runs one brass scan down the print. While the Google redirect starts: the button reads "Tomando tu huella…", the stamp lifts, the scan loops (a loader) and dark-brass circles mark the ridge endings; failure or stall puts the card back to rest. The card is `aria-hidden`. Reduced motion: everything in place, the press shows the marks. Brief: `docs/design-brief-lead-signin-ficha.md`.

**Fingerprint loader (every full-screen loading state).** `PrintBox`, inside any `StatusPanel tone="loading"`: a dark lightbox (`--c-desk`, 1px `--c-rule`, brass corner ticks, mono "Ficha 01 / Índice D.") holding one seeded whorl print. The ridges draw in from the core outward (about 1.4s), then a 2px brass scan line sweeps top to bottom in a calm loop. No steps or marks: a generic load has no real progress to show. The fallback of a route that is still downloading is titled for what it opens: "Buscando en el archivo…" (case list), "Abriendo el caso…" (desk, Detective), "Montando el tablero…" (Display). A loader that follows another within 1.5s continues the print instead of redrawing it. Reduced motion: the whole print, nothing moves. Small inline loading lines inside panels stay as muted text. There is no "Un momento…" panel any more.

**Identity check (sign-in handoff).** `IdentityCheck` is the single loading screen from `/callback` through the session gate to the case list, on the desk backdrop. One panel: the fingerprint loader's lightbox and a readout with the League Gothic title, a muted line and three mono steps (Huella recibida, Cotejo con el archivo, Tu mesa de investigación; ring pending, brass dot active, brass check done). Side by side from 768px, stacked below. The steps follow real states: `print` (Auth0 finishing: ridges draw from the core outward), `match` (registering the user: a brass scan line sweeps and brass marks blink on ridge endings), `enter` (identified: ridges go brass, marks lock, a brass "Identificado" stamp lands; held at least 600ms while the cases prefetch, at most 2.5s), `stalled` (after 15s: the print dims, the title is the alarm, Recargar / Empezar de nuevo). The route change between callback and gate continues the animation instead of redrawing it. Reduced motion: the print is whole and nothing moves; the stamp simply appears. The print is decorative (`aria-hidden`); the `role="status"` region announces the title. The stamp is a desk object (tilted); the panel is not.

**Profile menu (Lead top bar).** The account is a round 44px avatar chip (the initial, `--c-raised`, 1px `--c-line`, brass border while open) at the right end of the Lead's top bar: `AppHeader` on the archive pages and the desk's top bar next to the room count. It opens a disclosure (`ProfileMenu`): the avatar, the name (ellipsis) with a mono "Sesión iniciada" label, and a full-width "Cerrar sesión" row. A popover under the chip at every size (17.5rem, at most the screen minus 12px each side, `--shadow-lift`), right-aligned to the chip, so nothing ever covers the phone's bottom tab bar and there is no scrim: a press anywhere outside closes it. Esc, an outside press or the chip closes it, and Esc returns focus to the chip. The Sala has no account row any more.

**Case folder (Lead case list).** One folder per case: a flat `--c-surface` panel with a 1px `--c-raised` border, square top-left corner and a `--c-raised` mono tab ("Caso Nº 001", the list position). Only the cover is a desk object: tilted -2deg, `--c-text` frame, `--shadow-lift`, brass pin. The meta block is a `<dl>` with mono labels on dashed rules. The whole folder opens the case (the button's `::after` overlay); hover and keyboard focus (`:focus-visible` on the button) light the folder border. Header counter: zero-padded brass number plus a plural mono label.

**Archive sections (Lead Mis casos, Catálogo, case page).** `AppHeader` carries the two sections. From 760px they are text links after the brand; the current one has a 3px brass rule on the header's bottom edge. On a phone the same nav is a bottom tab bar like the desk's (icon + label, current tab brass with the 3px top rule); the case page drops it (`tabBar={false}`) because its "← Catálogo" back link and the buy bar own that space.

**Catalogue folder (Lead Catálogo).** The case folder again: flat surface, a `--c-raised` mono tab holding the genre (no tab and four round corners when the catalogue sends none), the cover as the only desk object. Then the title, one line of facts (players, duration, difficulty: an icon each, the label for screen readers; see **Fact levels**) and, under a dashed rule, the price in League Gothic or a brass mono "En tu archivo" with a check. The title link stretches over the folder; keyboard focus draws the 3px focus ring around the folder. One column on a phone, two from 760px.

**Case page (Lead).** Masthead (red rule, League Gothic title, a raised mono genre chip), the cover large, the facts as a filing label (`<dl>`, levels as in **Fact levels**, two columns on a phone, one ruled column beside the cover from 760px, where the cover and label stay put while the page scrolls), the synopsis on a ruled `--c-sheet` sheet with ink text (a desk object: lifted, tilted -0.4deg from 760px; a phone shows the first paragraph until "Leer más"), a muted line on how the case is played, then the buy panel: price and the one yellow "Comprar", or once owned "En tu archivo", the purchase date and "Abrir expediente". On a phone the buy panel is a bar fixed at the foot. "Comprar" opens the confirm dialog (cover thumbnail, title, price, "Comprar por 16,99 €"; both buttons disabled while "Comprando…"). After a purchase a brass "Archivado" stamp with the date lands on the cover once (`--t-slow`, so reduced motion just shows it) and focus moves to "Abrir expediente".

**Fact levels (Catálogo folders and the case page).** Difficulty and duration get louder as a case gets harder (`data-fact` + `data-level` 1–3, set by `facts()`). Difficulty: the bar glyph is a meter (`IconDifficultyMeter`, 2.5px stroke) whose bars fill to the level, empty bars in `--c-line`; Fácil muted, Media `--c-text`, Difícil bold `--c-string`, word and bars. An unknown difficulty code keeps the plain glyph and colour. Duration has no colour, only weight: under 90 min muted, up to 2 h plain, beyond bold with a `--c-text` clock (in the filing label, where every value is bold, short and mid drop to regular). The word always names the level, so colour is never the only signal.

 `--c-surface`, 1px `--c-line`, `--r-md`, no shadow. The status panel (loading, error, empty) is the template, except where a Display or Lead has no case left (Used ticket, Tied file): centred, 2rem uppercase League Gothic title, muted text, **no flicker animation**. Error and empty show a brass icon (alarm colour for errors). Loading shows the fingerprint loader instead of an icon, on every surface.

**Dialog.** A panel plus `--shadow-lift`. Used by the Lead confirm dialog (`.confirm__title` is uppercase League Gothic) and by the Display sound gate: a small mono uppercase label, a League Gothic title, muted explanation, one yellow primary button and a bordered secondary button. No tilt, no paper fill.

**Buttons.** 2px border, `--r-md`.
- Primary: `--c-brass` fill, `--c-on-brass` text. One per panel. On the case list only a sole case gets it; with several cases every button stays secondary until the API says which one is in progress.
- Google sign-in: the one allowed exception to the single yellow action, and to the no-pills rule. A white, full-width pill (`border-radius: 999px`) with the Google glyph on the sign-in screen, kept recognisable for brand reasons. No other button is a pill.
- Secondary: transparent, `--c-text`, border `--c-line`; border goes brass on hover and focus.
- Ink: dark fill with yellow text, for the single "next step" panel on the Lead desk.
- Danger: transparent with an alarm border; fills red on hover.
- Disabled: dashed border, muted text, no fill.

**Fields.** `--c-surface` fill, 1px `--c-line`, `--r-md`; hover border is brass; focus is the standard 3px `--c-focus` ring with 2px offset. Error is a `--c-string` border plus text, never colour alone.

**Blank ticket (Display join).** The sign-in's skeleton on the wall: no panel, the stripes and one lamp behind, text on the left and one desk object on the right (one column under 900px). The object is the blank copy of the Lead's ticket stub: `--c-file-paper` with `--c-manila-ink`, tilted -1deg and lifted, a vertical stamp-ink "Tablero" behind a dashed perforation with two notches, the "Código del tablero" header ("Válido para una pantalla" beside it from 900px) and eight mono slots, 4 + 4, each on an ink line; the next slot is tinted on a stamp-ink line. The ticket only shows the code and never takes focus or clicks: number keys, Backspace and paste work from any focus, which starts on the pad's `1` (a text field traps a TV remote, `docs/tv-remote.md` R7). Unlike the Lead's, it is drawn without masks or filters, for TVs. A wrong code turns digits and lines to stamp ink, with an icon and the text under the ticket; an accepted one gets an "Acceso concedido" stamp over the top edge, never over the digits. The on-screen pad is two rows of five digits, then Borrar and the yellow Entrar: keys are `--c-raised`, bold mono. A focused key turns to paper with ink text inside a 0.22rem brass ring (it grows with the wall). After a wrong code focus goes to Borrar and the next digit starts a new code; after a network failure it goes to Entrar. Motion: a digit strikes in (140ms), the stamp lands (260ms); reduced motion just shows them. Brief: `docs/design-brief-display-join.md`.

**Used ticket (Display and Lead, no case left).** `UsedTicket`, one object for every screen with no case left: the join's ticket, with the stub torn off along the perforation, the code under two redaction bars (it is never stored) and a stamp-ink stamp on paper across it. On the Display (`ClosedTicket`, the join's skeleton) it says "Archivado" or "Relevado", and one yellow button, focused on arrival with its ring set off from it, leads to the blank ticket. On the Lead (`ClosedDesk`, the sign-in's skeleton: beside the text from 820px, between the text and the button below) it carries the date after archiving, or "Sin acceso" when the reason is unknown, and the button leads to the cases. The ticket is `aria-hidden`. The stub pulls away (420ms) and the stamp lands (260ms), once; reduced motion shows both in place. No masks or filters. Brief: `docs/design-brief-closed-case.md`.

**Notice.** Surface fill, 1px `--c-line`; `role="alert"` switches the border to `--c-string-solid`.

**Seal (redaction).** Unrevealed hints and the solution render as black bars with a mono uppercase "Sin revelar". The hint text is never in the DOM.

**Next step card (Lead Investigación).** The one yellow panel of the stage: what to do now and its button ("Revelar la pista N", "Pasar a la siguiente etapa", "Iniciar acusación"). No eyebrow above its title. While the room is still working the unlock button is disabled with its reason (the API wants the solution revealed first).

**Hint files (Lead Investigación).** One file per hint and one for the solution, in a row that wraps (`.files`): a mono tab ("Pista 1 · Sellada"), then either the revealed text with "Visible en el tablero" or, sealed, a "Sin revelar" stamp over redaction bars and the reveal button of the next hint. The solution file has a flap and a `Confidencial` stamp. While accusing, the files collapse into one "Lo revelado" strip with a Ver todo toggle.

**Accuse bar (Lead).** Under the suspects: the picked name (League Gothic) with "Cambiar" and the yellow "Acusar a X"; nothing picked shows the hint text. Sticky above the tab bar on phones (where "Cambiar" is hidden: tapping another portrait changes the pick), static from 1024px where the suspects fit the height (`AccusationGrid fit`).

**Report slip (Lead Corcho).** The new-note form is a police observation slip, a desk object: `--c-sheet` paper, ink text, a brass clip, tilted -0.6deg, ruled textarea, a heading row "Parte de observación · Nº 005", Caso/Sobre rows on dashed rules and an "Agente" footer with the characters left. Under it the mugshot picker: one radio tile per suspect plus a two-column "Nota general" tile; the checked one gets a brass border and check. The yellow submit reads "Colgar en el corcho".

**Suspect folders (Lead Corcho).** Notes are grouped in folders on a grid: a mono tab with the mugshot, name and count, the notes on a flat surface. The empty board is a pin icon with a title and one line.

**Document cards (Lead Pruebas).** Each evidence image is a hint-file card: a mono tab "Doc 05" (one running number for the whole case), then the image in a 3:4 frame on `--c-desk` with `object-fit: contain` (never cropped), then the name. Grouped under stage strips: mono "Etapa 03 · actual" (the "actual" in brass), a 1px `--c-rule` line and a mono count. An empty current stage is a dashed `--c-rule` slot with a brass folder icon. Flat: no tilt or polaroid frame. Lead and Detective use this (`EvidenceGallery variant="files"`); the Display keeps the plain gallery.

**Document viewer (Lead and Detective Pruebas).** `DocumentViewer`: the document whole on `--c-desk`, its mono "Doc 05" and name, the zoom (Alejar, a mono percentage, Acercar, "Ver entero") and the yellow close. Full screen on a phone with the zoom at the bottom, under the thumb; one bar on top for a phone on its side and from 48rem, where it is a dialog again. Gestures live in `panZoom.ts`: pinch around the fingers, drag with a short glide (none under reduced motion), double tap, trackpad, and arrows, `+`, `-`, `0`. The stage has `touch-action: none`, so the page never moves or zooms behind it. Every document opens at 100% (all of it in view). The Display's viewer is a separate one, for the TV remote.

**Ticket stub (Lead Patrulla and the briefing).** The display code is a paper ticket, a desk object: `--c-file-paper` with `--c-manila-ink` (the paper the Display prints its arrival on once the code is typed), tilted -0.6deg and lifted (`.stub-wrap` carries the tilt and shadow, since the notch mask would clip them). A vertical stamp-ink mono "Tablero" column sits behind a dashed ink perforation with notches cut top and bottom (a CSS mask); then a "Código del tablero" header over a thin ink rule (on Patrulla, the label with its help tip), the code in ink mono split 4 + 4 on one line, and the hint line (Patrulla) or "Válido para una pantalla" (briefing, only on phones taller than 760px). Without a stored code it is a dashed slot with the security line.

**Invite card and QR dialog (Lead Patrulla).** The card holds the title, the hint ("caduca a los 10 minutos") and one button: yellow "Expedir pase" (or "Expedir otro pase" after expiry), or, while a code is valid, the "Pase en vigor" label with a secondary "Mostrar QR". The QR opens in a small `--c-sheet` dialog (max 22rem, never full-screen), with a League Gothic title "Únete a la patrulla", the QR, the 10-minute line, a copy icon button and an X. A backdrop click or Esc closes it. No countdown anywhere.

**ID badges (Lead Patrulla).** The table is a grid of flat badges (surface, 1px `--c-raised`): round avatar with one 22px icon per role, never an initial (a shield with a star for the Lead, a TV for the Tablero, a hat and glasses for every detective, named or not; `ROLE_ICON` in `MembersList`), bold name (ellipsis with the full name in `title`), muted "De servicio desde las HH:MM", and the remove icon button. The Lead's own badge has a `--c-line` border and a brass avatar ring, and no remove button.

**Folder tabs (Display).** The view switcher sits on the board's top edge as folder tabs (League Gothic word, icon, key number); the active tab takes the board colour and joins it, and is the only one with a filled brass number (the others are outlined in `--c-line`; the phone's `3` stays filled, it is not a view). Still a tablist: arrows switch, `1`, `2` and `4` from anywhere, and the focus ring goes with them. Under 900px it stays a pill row.

**Character at full size (Display).** The polaroid and their post-its on a solid `--c-desk` backdrop, with a brass arrow button back (no tooltip). Without notes: three dashed `--c-line` outlines at a post-it's size, fading, over a League Gothic "Ni una nota" and one muted line saying where notes will appear (dropped once the case is finished). A long list scrolls with Up and Down. Under 900px the notes go below a smaller photo.

**Docked phone (Display, from 900px).** Board two thirds, notebook one third; the phone lies in the notebook column with only its top showing (the notebook keeps that strip clear) and a red count of unread messages and missed calls. It rises, centred over a dimmed column, while it rings, shows a banner or is in use, and goes back after 30s idle. In the evidences and accusation views it is put away entirely until something happens.

**Lamp (connection).** Mono `--fs-xs`, a 0.625rem brass dot; hollow while connecting, hollow red when closed. It never wraps. In the Lead's phone top bar (under 480px) a live lamp is the dot alone, its text kept for screen readers; any other state shows its words and the room count steps aside.

**Red rule.** A 3rem by 3px `--c-string-solid` bar under mastheads (`.rule-red`).

**Detective (phone).** A flat `--c-desk` page: no gradient, stripes or lamp (those are Lead-only). The case file is a panel (`.notebook`) with a mono label, an uppercase League Gothic title and a `.rule-red`-style bar under it; hints are separated by `--c-rule`. Characters are flat cards (surface, 1px line, League Gothic name, photo in `--c-raised`); a ruled-out character is greyscale with a black mono tag. The bottom tab bar marks the active tab with a 3px brass top rule. A character opens as a bottom sheet (a dialog with `--shadow-lift` from 768px). The outcome is a full-screen stamp (`INOCENTE` in alarm red, success in yellow), a desk object, over a `rgb(15 15 15 / 0.96)` cover. Join is a plain form: mono label, League Gothic title, one yellow button. An accepted code goes brass with "Acceso concedido" for 650 ms, then the Display's teletype (`Teletype`, see Arrival) prints Central's posting order over the welcome card (Alta, Hora, Órdenes, then the codename keyed out slowly in red ink, about 4 s in all); the sheet is torn off and the codename flies into the card's name, which comes up around it. Silent. It always plays to the end (taps and keys are dropped meanwhile, `useInputBlock`), then focus lands on "Abrir el expediente". It plays only straight after a join (a returning seat goes straight in). Reduced motion: the printed sheet holds 1.4 s, then fades. It announces "Alta aceptada. Tu nombre en clave: …" once through `role="status"`. Accuse is the single yellow action on the case view. When a stage unlocks or a solution is revealed, a strip of barrier tape (`TapeStrip`) whips in across the top for about 3 s ("Etapa 3 desbloqueada" with the stage title, or "Solución revelada · Mira el tablero"; never the solution, which a detective does not receive); a tap pulls it off. Reduced motion: it fades.

**Display objects.** Polaroid (a Polaroid 600 print, 88:107 with a square photo: frame `#d8d8d5` with faint grain, thin even sides and top, a fixed bottom strip with the League Gothic name fitted to one line or two balanced lines, never broken inside a word and never growing the card; held by a brass thumbtack drawn in SVG through the top border, lit from the room's top-left. Tilt turns the print around the tack and the tack turns back, so its light never moves. On the board the print hangs still: focus puts the yellow ring around it in one frame, with no turn, lift or transition, so a TV never lags behind the remote. `.polaroid` in `polaroid.css`, shared by the board, the focused character and the accusation grid), post-it (a 5:4 sheet of yellow paper with a darker glue strip along the top edge and paper grain, no pin; it rests a few degrees curled away from the felt; handwriting, font fitted to the note), notebook (grey ruled sheet, written in solid graphite `#34343a`), wire wastebasket (4.6rem, seen from above, bottom-right of the board), phone (metal body). Their colours (paper, glue, graphite, eraser rubber, wire) are object colours like the ones above, not tokens. Tilt, pins and stamps belong to these objects only, never to panels or dialogs. The phone's call screen uses round icon-only buttons: alarm red to decline or hang up, and a phone-local accept green (`--ph-accept`, `#2fb457`) to answer; that green exists nowhere else in the app.

**Tape moments (Display).** Three events take the whole wall with one barrier-tape kit (`Tape`, `TapeMoment`), each tape doing a different thing so the kit never repeats itself. *Stage unlocked:* a "Paso restringido" strip is pulled taut, hums, rips in the middle and the halves fall away; "Etapa 03", the title and "de 3 · nuevas pruebas" show through the gap, then the wall goes to Pruebas (about 3 s). *Solution revealed:* the sheet (`--c-sheet`, tilted -0.6deg, lifted) is slapped up sealed by two crossed "Confidencial · No abrir" strips that are peeled off one by one (a curl rides the peel), then the answer in League Gothic, alone for 1 s, and under it the walkthrough (no heading; one paragraph per line, one column) typed out at the finale's speed with a 0.6 s breath between paragraphs. The text to come holds its place unseen, so the sheet never grows. The whole text then stays until it could be read aloud (at least 8 s; 10 s in all without a walkthrough), an ink timer bar running down over it; OK, Esc or the button close it at any point. A text that does not fit steps down one size; past that (well over 400 characters) it follows the line being typed, waits on each paragraph, and scrolls with Up and Down once told. It replaces the old solution takeover; hints keep the takeover, and a hint revealed during a moment waits for it. *Accusation begins:* six "Escena del crimen · No pasar" strips slap across from alternating sides, then a wide strip lands hard ("¿Quién fue?" and the attempts left) with one shake; the strips pull away onto the suspects, and two thin strips stay on the accusation board's edges until the case ends (they slide in only when it happened live). Each moment waits up to 1.5 s for its data (the new stage, the solution) and is skipped otherwise; a replayed event plays nothing. The `tape*` cues (stretch, rip, peel, slap, thud) are synthesized and timed to the choreography. Reduced motion: every moment shows its end state and fades (torn halves already hanging, no strips, typing or timer bar on the solution, the strips still). The tape is decorative; each moment announces itself once through `role="status"`.

**Case finale (Display).** Solved or with the attempts used up, the same film title card and then a cell, made of cuts so a TV with weak graphics has nothing to drop: the wall cuts to black, "Fue" (muted), the culprit's name in League Gothic (1.6 s), then the dark again and a cell door heard rolling shut. The lamp comes on as the latch slams (1.28 s into the cue, with one 60 ms dip) and the culprit is already behind bars; a second later the rest of the room comes up (a 600 ms opacity fade, the only motion) and the report types (about 7 s in all). The door never moves, nothing is measured and no filter or blur is used: the end board is built behind the black, which turns into the lamp's pool (`.cell-light`). Cues: `lift` on the black, `string` under "Fue", `stamp` on the name, `cellDoor` in the dark. Unsolved differs only in tone: the name in `--c-text` instead of brass, `sting` under it, and the door's enamel plate; it starts once the last "Inocente" has landed. Reduced motion: only the `cellDoor` or `sting` cue and the end board. Mockup: `docs/mockups/display/celda.html`.

**Cell door (Display and phones).** `CulpritPrint`: worn steel bars hung plumb over the tilted print, covering all of it, with a "Culpable" plate (brass when solved, chipped enamel when not) and the culprit's name on a card in a steel holder, set live in League Gothic. Steel, brass, enamel, light and shadow are baked into four images (`src/components/cell/`, rendered by `docs/mockups/display/celda-render.html`); the plates carry the word, so a new language needs its own. On the phones the live sheet opens dark, the lamp comes on after 650 ms with the buzz (later if the culprit is still being read, at most about 2 s), then the words; reopened, it is simply lit.

**Arrival (Display).** Straight after an accepted display code, and only then (a one-shot in-memory flag: a refresh opens on the wall), the ticket is stamped "Acceso concedido", held for 700 ms, and the wall opens behind a teletype (`ArrivalMoment`). The sound question comes first, over the idle desk. Then Central's message comes up on file paper (`--c-file-paper`, `--c-manila-ink`, header in `--c-stamp-ink`, tractor-feed holes) a line at a time, already printed (`feedLines`: one movement of the finished sheet, no letters appearing one by one; only the Detective's is typed letter by letter): route, stage, subject (the stage title), patrol on duty, time, "Tablero conectado". The sheet is torn off, the three values the stage band shows are underlined in red, and they lift off the paper and fly to the band's stage chip, title and badge, crossfading from the typewriter face to the band's face and turning brass, while the room comes up and the machine drops away (about 4 s in all). The wall's first reads start as soon as the code is accepted (`wallQueries.ts`); the printer idles until they are in and the photos are decoded, 3 s at most, and then prints without the lines whose data has not come. It always plays to the end: from the answered sound question on, keys and clicks are dropped (`useInputBlock`; browser shortcuts still work), and focus waits on the selected view tab. The `teletype` and `tear` cues are synthesized. The teletype (`Teletype`, `teletypeMotion.ts`, `teletype.css`) is shared with the Detective's join. Reduced motion: the whole printed sheet holds 1.4 s, then fades. It announces "Tablero conectado." once through `role="status"`; the phone and tape moments wait for it.

**Board effects (Display).** TVs have weak graphics: the felt is two ready-made pictures (`src/styles/felt/`, drawn by `scripts/felt.py`: a grain tile and the light with its dark edges) on a layer of its own, never gradients or an inset blur; the board's polaroids, tacks, post-its and notebook use box shadows and flat fills, with no CSS or SVG filters and no blend modes, and no animation changes a blur.

**Sound (Display).** The verdicts, the call, the message tone, tape, stamps, pens and paper are short CC0 recordings in `src/display/sounds/` (sources in its `CREDITS.md`; only CC0, never a brand's tone), cut and levelled by `recordings.ts`. The call is a phone vibrating on a table, with no ringtone: one buzz every 3.5 s until it is answered, its highs boosted for TV speakers, and the phone on screen shakes to the same beat. The teleprinter, the string and the finale's lift are synthesized in `sound.ts`. Verdicts are loudest, then tape and stamps, then pens and paper, which vary slightly each time. The files load in the background from the code screen on (and on a refresh of the wall), decoded as they arrive; until a verdict, call or message is loaded its synthesized version plays, and the small ones stay silent. Muting cuts whatever is sounding. Audition page: `docs/mockups/display/sonidos.html`.

**Board motion (Display).** Notes change on the desk the way paper does, with three tools seen from above and no hands: a black marker for post-its, a graphite pencil for the notebook, a pink eraser. A new post-it: a pad slides in, the marker writes the note on its top sheet, the sheet is peeled off (curling), carried to its spot and pressed down along the strip. An edited post-it: the marker scribbles over the old words and writes the new ones. A removed post-it: peeled off, crumpled into a ball and tossed into the basket, drawn on a Canvas 2D mesh over the board (`paper.ts`, `paperCanvas.ts`); it falls back to a fade when there is no 2D context. Notebook: the pencil writes a new paragraph; an edit is rubbed out by the eraser (crumbs, a faint ghost and smear stay), then written again; a removal is rubbed out and the rest close up. Durations follow the text (writing about 45ms a letter, 450ms to 1.5s), the fixed part halves under a backlog, and sounds (`pen`, `rub`, `paper`, `crumple`, `toss`) are timed to the same choreography (`noteMotion.ts`). Reduced motion: no tools, pad or crumpling; words fade in or out in 350ms. Tools, pad and canvas are `aria-hidden`; the desk announces each change once.

## Rules

Do:
- Take every colour, radius, shadow and font from the tokens.
- Keep one yellow action per panel and one accent per screen.
- Write titles in uppercase League Gothic and labels in uppercase mono.
- Give every state a non-colour signal (text, icon, border style).
- Keep the focus ring visible and large enough for a remote (3px, brass).

Don't:
- Use paper fills, rotation, soft shadows or pill shapes on panels and dialogs.
- Use red for decoration or for anything that is not an alarm (the one exception is the Difícil fact level).
- Put a second yellow button in a panel.
- Hard-code hex values or the legacy brown and brass (`#e0b95f`, Special Elite).
- Show unrevealed hint or solution text on the Lead.
- Introduce a light theme.

## Adopting it on a new surface

1. Add a scope class or reuse `:root.is-wall`, with the token block above.
2. Check shared components (`components.css`) pick up the tokens; add a scoped override only where the shape differs (see the status panel overrides).
3. Verify at the project viewport matrix and with `prefers-reduced-motion`.

Related: `DESIGN.md` (full system and surface details), `PRODUCT.md`, `docs/mockups/lead/`, `docs/design-brief.md`.
