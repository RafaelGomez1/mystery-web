---
name: Kulprits
description: A cooperative detective game played across a Lead's tablet, a shared wall Display and friends' phones, in one dark noir editorial theme.
colors:
  desk: "#0f0f0f"
  surface: "#171717"
  raised: "#202020"
  line: "#6b6b6b"
  rule: "#333333"
  text: "#d4d4d4"
  text-muted: "#a3a3a3"
  accent: "#e8c547"
  on-accent: "#0f0f0f"
  alarm: "#ff2d2d"
  alarm-text: "#ff6a6a"
typography:
  display: { fontFamily: "League Gothic", textTransform: uppercase }
  body: { fontFamily: "Atkinson Hyperlegible", fontSize: 1rem }
  label: { fontFamily: "JetBrains Mono", fontSize: 0.8125rem, textTransform: uppercase }
rounded:
  sm: 2px
  md: 4px
---

# Design system

**The reference is [`docs/noir-theme.md`](docs/noir-theme.md)**: tokens, type, shape, components and rules. This file is a pointer so tools that read `DESIGN.md` find the current system.

One theme for every surface, dark only, defined once in `src/styles/tokens.css`:

| Surface | Routes | Styles |
|---|---|---|
| Lead (tablet) | `/signin`, `/callback`, `/lead/*` | `lead.css` (`.lead`) |
| Display (wall) | `/display/*` | `display.css`, `phone.css`, `accusation.css` (`:root.is-wall` only scales type for the TV) |
| Detective (phone) | `/join`, `/detective/:id` | `detective.css` |

Shared controls (buttons, fields, notices, status panels, dialogs, lamp) live in `components.css` and `pages.css` and need no per-surface overrides.

Principles: one yellow action per panel, red only for alarms, flat panels with 1px borders, uppercase League Gothic titles, mono labels, nothing under 12px, body at least 16px. Tilt, pins, stamps and paper belong to desk objects (Display, outcome stamp), never to panels.

Detective specifics: a flat `--c-desk` page, a surface case-file panel with a red rule under its title, flat character cards, a bottom tab bar with a brass top rule on the active tab, a bottom sheet (dialog from 768px) for a character, and a full-screen outcome stamp. Accuse is the single yellow action on the case view.

History: the earlier warm "evidence board" look (brown desk, brass `#e0b95f`, Special Elite, light theme) was removed when the Detective moved to noir; see git history before that change if you need it.
