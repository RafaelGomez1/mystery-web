# Plan: less help text, icon-first actions (agreed in /grill-me)

The previous plan (evidence and lead fixes) is kept in `docs/plan-evidence-lead-fixes.md`.

## Scope
Lead and Display only. Detective waits for its own redesign.

## Settled
- **Icons:** `lucide-react` at `strokeWidth={1.75}`; migrate the 12 hand-drawn icons so there is one family. The Google logo stays (brand mark).
- **Icon-only (accessible name + tooltip on hover/focus, long-press label on touch):** sign out, regenerate invite code, copy link, remove (member/note), edit, zoom, close, abandon.
- **Abandon:** the danger-zone box goes; a small red icon button opens the confirmation dialog, which keeps the full wording.
- **Text stays:** only the one brass primary per screen ("Revelar pista N", "Generar código de invitación" on first use, "Acusar a ...") and "Revelar la solución". Lead tabs stay icon + short label.
- **QR block:** QR, countdown, copy-link icon button (check once copied; clipboard fallback selects the link), small regenerate icon. The typed URL and "anteriores siguen valiendo" line go.
- **Help text:** cut text that restates a heading or control (`roomLead`, `evidenceLead`, `board.intro`, `unlockHint`, `nextHintText`, display-code hint, invite hint). Consequence text only inside confirmation dialogs. `otherDevice` warning only when it applies. One-time instructions go behind a small "?" popover.
- **Display:** larger icons scaled for TV, label on the active item only, clear d-pad focus ring. "Volver al tablero", the Tablero/Pruebas switch and "Sonido" follow this.
- **Unchanged:** header chips ("En directo", "N en la mesa"); removed strings are deleted from `es.ts`.

## Constraints
44px tap targets 8px apart, no text under 13px (DESIGN.md), tests that find buttons by text are updated (role+name queries keep passing), `docs/screenshots/` regenerated at the end.
