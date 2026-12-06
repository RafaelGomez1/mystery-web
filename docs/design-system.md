# Mystery design system (v0.1)

Direction: **night desk**. A detective's desk under a lamp: manila case folders, aged paper, brass, red string, film grain.
Style references from the ui-ux-pro-max data: Vintage Analog / Retro Film, Skeuomorphism (tactile paper), Dark Mode.
Note: the skill's `scripts/search.py` needs Python 3.10+ and this machine has 3.9.6, so the system was assembled from the
skill's data files (styles, typography, colors, UX rules) by hand, not from the `--design-system` generator.
Tokens live in `src/styles/tokens.css`. Plain CSS variables, no UI kit.

## Color (contrast measured, WCAG ratios)
| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `--c-desk` | #0D0A07 | #E8DEC6 | page background |
| `--c-surface` | #2A2118 | #FFFFFF | cards, folder |
| `--c-raised` | #3A2E21 | #FFFDF7 | raised controls |
| `--c-text` | #EFE4CF (15.0 on desk) | #2A2017 (13.1) | body |
| `--c-text-muted` | #B9AA8E (6.9 on raised) | #5C4D3A (6.7) | secondary |
| `--c-brass` | #D9B15A (8.7 on surface) | #7A5A12 (5.9) | primary actions, links, focus |
| `--c-string` | #E8564A (4.9 on surface) | #A82F26 (6.2) | "needs attention", errors |
| `--c-ok` | #7FB38A | #2F6B3E | success |
Rules: one attention accent (string red). Texture never sits under body text without a solid surface. No pure white fills in dark.

## Type
- Typewriter **Special Elite**: page and section titles, the brand, stamps, polaroid names and the big code digits only (never long text, never UI labels). Handwriting **Caveat**: Display wall slips only, never required reading. Tabs, counters, timers, keypad digits, badges and every Lead note or message are Atkinson.
- Sans **Atkinson Hyperlegible**: all body and UI text. All self-hosted via `@fontsource` (no runtime font calls). Latin-ext covers Spanish.
- Scale: 13 / 15 / 16 (body) / 20 / 26 / fluid 32-52 px. Nothing below 13px; body 16px, line-height 1.55. Only the Display wall (`:root.is-wall`) scales for TV: root 175% (1800px+, 28px body at 1080p) and 350% (3000px+, 56px at 4K), content capped at 60rem. Lead and Detective stay at 16px on every screen. `--c-line` is 3:1 against surfaces (borders must be visible); the fluid heading is 28-40px.

## Space, shape, layout
4px base (4, 8, 12, 16, 24, 32, 48, 72). Radii 6 / 12 / 20. Tap targets 44px minimum, 8px apart. Content max 72rem on laptop and larger.
Breakpoints are content-driven: phone one column and bottom tabs; 768px+ left rail; 1100px+ two columns: the stage actions panel (wide, brass border) beside Case, Members and Phone, with the Board full width below.

## Components
- **Folder card**: surface, 1px line border, tab on top edge, paper shadow. **Button primary**: brass fill with dark text, 44px tall;
  secondary: outline; danger: string red. **Tab bar** (bottom, max 5, icon + label). **Rail** (tablet+). **Case card**: cover, title,
  purchase date, one action. **Status panel**: icon, title, text, actions, used for loading, errors, empty states in clerk voice.
- Focus: 3px `--c-focus` outline with 3px offset on everything, visible on TV remote navigation.
- Icons: inline SVG, 1.75px stroke, themed (magnifier, key, lamp, folder, phone, pin, people, badge). No emoji.

## Motion
Fast 140ms (press), base 260ms (state), slow 640ms (lamp on, folder open), ease-out `cubic-bezier(.22,1,.36,1)`.
Animate transform and opacity only. `prefers-reduced-motion`: durations collapse to ~0 and the lamp is a still glow.

## Voice (Spanish, Spain)
Informal "tú" to the Lead, "vosotros" for the group. Short, calm, clerk tone: "Abre el expediente", "Algo ha fallado. Inténtalo de nuevo."

## Display extension (v0.2)
The Display (shared wall) reuses the system above and adds only what a ten-foot, read-only screen needs. Tokens are in `src/styles/tokens.css`.
- **Cork** (`--c-cork`, `--c-cork-deep`): board backdrop only. Text never sits on cork; it sits on a paper slip (`--c-postit`, ink `--c-postit-ink`, 12:1) or a polaroid card (`--c-polaroid`).
- **Polaroid**: portrait, 3-6px paper border, typewriter name in the white strip, rotated by -2 to +2 degrees (stable per character index), brass **pin** at the top edge. **Slip** (post-it): handwriting face, never required reading alone: the same words are also in the accessible text. Notes sit under the photo, joined by a thin red string (`--c-string-board`) that draws when a note arrives.
- **General notes**: one larger paper sheet, typewriter heading, sans body.
- **Stage band**: top band, stage stamp (typewriter, brass), title, challenge in the largest reading size; lamp, mute and members badge at the right edge.
- **Nav**: two-item segmented bar (Tablero, Pruebas), 3px focus ring, 44px minimum (72px on TV), d-pad left/right when focused, `1` and `2` from anywhere.
- **Phone dock**: permanent right column (28%, min 18rem), paper handset header, newest entry highlighted, buzz or ring shake in place (transform only).
- **Takeover**: full main-area sheet for hint, solution, wrong accusation and case closed, 6 s (`--t-takeover`), then the previous view returns.
- **Scale**: `--board-scale` (1 down to 0.8) shrinks names and notes to fit; below 0.8 the board pages by characters. Note text at 0.8 is still 28px at 1080p.
- **Safe margin**: 5vw and 5vh from 1800px wide (TV overscan), 1.25rem and 1rem below.
- **Motion** (transform and opacity only): slip drop 360ms, string draw 640ms, buzz 600ms, takeover in 260ms. All collapse under `prefers-reduced-motion`.

## Detective extension (v0.3)
The Detective (phone, read-only) reuses the system above. `scripts/search.py` still needs Python 3.10+ (this machine has 3.9), so
this was derived by hand from the skill's rules: `bottom-nav-limit`, `tab-badge` (sparingly, clear on visit), `modal-escape` (swipe
or button to close), `contextual-live-badge-updates` (announce a full phrase, do not move focus), `toast-accessibility` (polite).
Tokens are in `src/styles/tokens.css`. Direction: a **field notebook** (paper pages, ruled lines, ribbon bookmark) on the night desk.
- **Notebook page**: `--c-paper` surface, ink text (`--c-ink`, 13:1), faint ruled lines (`--c-rule`) only as a background under
  a solid paper fill, never behind small text without that fill. Radius 6px, paper shadow.
- **Bottom tabs** (phone, 2 items: Caso, Personajes): 56px tall, icon + label, safe-area padding. The active tab shows a brass
  **ribbon** (a notched strip hanging from the bar's top edge) and a bold label: shape plus text, never color alone.
- **New dot**: 10px string-red dot with a text twin ("Novedades") for screen readers. Appears on an inactive tab when a stage or
  hint changed, clears when the tab opens.
- **Portrait gallery**: 2 columns on phone, 3 at 768px, 4 at 1100px. Polaroid-style card, name in typewriter on the strip.
- **Character card**: bottom sheet on phone (rises with transform, drag handle, swipe-down, Esc and a Close button), centered
  modal at 768px+. Backdrop dims the page; it does not blur it.
- **Outcome sheet**: full-screen paper with a large rubber stamp (WRONG in string red, CASE CLOSED in brass), the accused portrait
  and a text line. Auto-dismisses after 6 s and has a Close button. Reduced motion: the stamp is simply shown.
- **Layout**: phone one column plus bottom tabs; 768px+ two columns (Case 3fr, Characters 2fr), no tabs; content max 72rem;
  1800px+ one column with the root scale. No sound: no mute control or unlock gate in this tree.

## Surfaces and naming (v0.4)
- **Two surface recipes** in `components.css`: a *card* (`.card`, `.invite`, `.hint-row`, `.code-card`, `.case-card`: surface fill, 1px `--c-line` border, radius md, padding s-4) and a *compact card* (`.card--compact`, `.member`, `.note`, `.suspect`: radius sm, padding s-3). Components add layout only; they do not set their own background, border, radius or padding.
- **One name, one meaning.** Lead page = `.lead-page*`; Detective notebook page = `.nb*`. The generic `.page*` family is gone. Stylesheets are still global, so a new class must be unique across `base`, `components`, `pages`, `display` and `detective`.
- **Lead is flat.** Tilts, pins, manila tabs and ruled lines belong to the Display wall, polaroids and the Detective notebook. Lead screens (sign-in folder, case cards, desk panels, notes) are square to the grid with no rotation.
