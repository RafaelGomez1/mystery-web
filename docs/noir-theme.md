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
- **One accent per screen.** Yellow is the only colour that asks for an action. Red is the alarm and nothing else.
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
| `--c-redact` | `#000` | redaction bars (dossier, loading scan, sealed hints) |
| `--c-line-lit` | `#8a8a8a` | secondary button border inside `.lead-room`, where the lamp glow would drop `--c-line` under 3:1 |
| `--c-string` / `--c-string-solid` | `#ff6a6a` / `#ff2d2d` | alarm text / alarm fills and borders |
| `--c-wine`, `--c-wine-bg` | `#5c0a0a`, `#1d0b0b` | wrong or rejected states (Lead) |

Display only, objects on the desk: board felt `#1d1e1c` (edge `#2b2c2a`), post-it `#f1d964` with ink `#0f0f0f`, polaroid frame `#d8d8d5`, notebook sheet `#d4d4d4`, phone metal `#2a2b2d`. Caveat is the handwriting font and is used only on post-its and the notebook.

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

- Radius: `--r-sm` 2px (chips, small controls), `--r-md` 4px (panels, buttons, inputs, dialogs), `--r-lg` is also 4px here. Nothing rounder, no pills.
- Borders: 1px `--c-line` on panels, inputs and dialogs; 2px on buttons.
- Space: the `--s-1` to `--s-8` scale (0.25rem to 4.5rem). Tap targets are at least `--tap` (44px).
- Shadow: `--shadow-paper` is `none`. `--shadow-lift` (`0 16px 40px rgb(0 0 0 / 0.6)`) is only for **dialogs** and objects that are physically lifted (Display takeover sheet, polaroids, post-its). Panels, cards, inputs and status panels get none.
- Backdrop behind dialogs: `rgb(5 5 5 / 0.8)`; the sound gate uses `rgb(15 15 15 / 0.96)`.
- Motion: transform and opacity only, 140ms press, 260ms state, 640ms slow, `cubic-bezier(.22,1,.36,1)`. Under `prefers-reduced-motion` durations collapse to about 0 and nothing loops. The one allowed loop is the Lead loading panel's scan line, and only when motion is allowed.

## Components

**Desk backdrop (`.lead-room`).** Sign in, the case list and every Lead `StatusPanel` sit on the same static backdrop: the faint brass stripes plus one lamp spot at the top right, both fixed and behind the content (`z-index: -1`). Text never sits on it directly. A nested `.lead-room` draws nothing, so a status panel inside the case list does not double it.

**Dossier (sign in).** A closed case file as a desk object: raised back and tab, a paper sheet, a brass clip, a surface front with redaction bars and a red `CONFIDENCIAL` stamp, tilted 2.5deg. Decorative (`aria-hidden`). Tilt, clip and stamp belong to desk objects like this and the Display objects, never to panels.

**Panel / card.** `--c-surface`, 1px `--c-line`, `--r-md`, no shadow. The status panel (loading, error, empty) is the template: centred, 2rem uppercase League Gothic title, muted text, brass icon (alarm colour for errors), **no flicker animation**. On the Lead the loading panel adds four black redaction bars with a brass scan line sweeping across them. Lead gets it from `.lead .status-panel`; the wall from `:root.is-wall .status-panel`.

**Dialog.** A panel plus `--shadow-lift`. Used by the Lead confirm dialog (`.confirm__title` is uppercase League Gothic) and by the Display sound gate: a small mono uppercase label, a League Gothic title, muted explanation, one yellow primary button and a bordered secondary button. No tilt, no paper fill.

**Buttons.** 2px border, `--r-md`.
- Primary: `--c-brass` fill, `--c-on-brass` text. One per panel. On the case list only a sole case gets it; with several cases every button stays secondary until the API says which one is in progress.
- Detective join: on sign-in a full-width secondary button under the Google button ("Soy detective: unirme con un código"), 44px, so a friend who lands here finds it.
- Google sign-in: the one allowed exception to the single yellow action. A white button with the Google glyph on the sign-in screen, kept recognisable for brand reasons.
- Secondary: transparent, `--c-text`, border `--c-line`; border goes brass on hover and focus.
- Ink: dark fill with yellow text, for the single "next step" panel on the Lead desk.
- Danger: transparent with an alarm border; fills red on hover.
- Disabled: dashed border, muted text, no fill.

**Fields.** `--c-surface` fill, 1px `--c-line`, `--r-md`; hover border is brass; focus is the standard 3px `--c-focus` ring with 2px offset. Error is a `--c-string` border plus text, never colour alone.

**Code slots (Display join).** Eight mono slots in two groups of four with a gap, over one real hidden numeric input; the input takes focus and paste, the slots only display. Keys of the on-screen pad are `--c-raised` with a mono face and a yellow "enter" key.

**Notice.** Surface fill, 1px `--c-line`; `role="alert"` switches the border to `--c-string-solid`.

**Seal (redaction).** Unrevealed hints and the solution render as black bars with a mono uppercase "Sin revelar". The hint text is never in the DOM.

**Lamp (connection).** Mono `--fs-xs`, a 0.625rem brass dot; hollow while connecting, hollow red when closed.

**Red rule.** A 3rem by 3px `--c-string-solid` bar under mastheads (`.rule-red`).

**Detective (phone).** A flat `--c-desk` page: no gradient, stripes or lamp (those are Lead-only). The case file is a panel (`.notebook`) with a mono label, an uppercase League Gothic title and a `.rule-red`-style bar under it; hints are separated by `--c-rule`. Characters are flat cards (surface, 1px line, League Gothic name, photo in `--c-raised`); a ruled-out character is greyscale with a black mono tag. The bottom tab bar marks the active tab with a 3px brass top rule. A character opens as a bottom sheet (a dialog with `--shadow-lift` from 768px). The outcome is a full-screen stamp (`INOCENTE` in alarm red, success in yellow), a desk object, over a `rgb(15 15 15 / 0.96)` cover. Join follows the Display join pattern: mono label, League Gothic title, one yellow button. Accuse is the single yellow action on the case view.

**Display objects.** Polaroid (frame `#d8d8d5`, League Gothic caption, brass pin), post-it (yellow, handwriting, font fitted to the note), notebook (grey ruled sheet), phone (metal body). Tilt, pins and stamps belong to these objects only, never to panels or dialogs.

## Rules

Do:
- Take every colour, radius, shadow and font from the tokens.
- Keep one yellow action per panel and one accent per screen.
- Write titles in uppercase League Gothic and labels in uppercase mono.
- Give every state a non-colour signal (text, icon, border style).
- Keep the focus ring visible and large enough for a remote (3px, brass).

Don't:
- Use paper fills, rotation, soft shadows or pill shapes on panels and dialogs.
- Use red for decoration or for anything that is not an alarm.
- Put a second yellow button in a panel.
- Hard-code hex values or the legacy brown and brass (`#e0b95f`, Special Elite).
- Show unrevealed hint or solution text on the Lead.
- Introduce a light theme.

## Adopting it on a new surface

1. Add a scope class or reuse `:root.is-wall`, with the token block above.
2. Check shared components (`components.css`) pick up the tokens; add a scoped override only where the shape differs (see the status panel overrides).
3. Verify at the project viewport matrix and with `prefers-reduced-motion`.

Related: `DESIGN.md` (full system and surface details), `PRODUCT.md`, `docs/mockups/lead/`, `docs/design-brief.md`.
