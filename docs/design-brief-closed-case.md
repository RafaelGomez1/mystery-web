# Design brief: closed-case screens (Display and Lead)

Replaces the grey `StatusPanel` box on the screens where a client has no case left. Theme: `docs/noir-theme.md`. Remote: `docs/tv-remote.md`.
Mockups (launch config `mockups`, port 5190; `&chrome=0` hides the review bar):
- Display: `docs/mockups/display/cerrado.html?v=a&state=gone|replaced` (`v=b` is the folder, not chosen for the Display)
- Lead: `docs/mockups/lead/archivado.html?state=archived|gone`

## 1. Job
- **Display (Operate):** the room sees that the board is off and can connect another case with one press of OK.
- **Lead (Operate, phone first):** after archiving, confirm it happened and go back to the cases. After losing access, say so and offer the same way out.

## 2. Direction
Text straight on the desk and one object beside it, as on the join and the sign-in. Each client gets the object it used:
- **Display, the used ticket:** the join's ticket with its stub torn off, the code under redaction bars (it is never stored, so there is nothing to show) and a stamp. The button leads to the blank ticket.
- **Lead, the tied file:** the case folder tied with red string and stamped.

## 3. Screens
| Screen | When | Title and text | Stamp | Button |
|---|---|---|---|---|
| Display `gone` | `investigation.canceled`, or a `401` with nothing loaded | `display.gone.*` | Archivado | Introducir otro código |
| Display `replaced` | Stream closed after it was open, no terminal event | `display.replaced.*` | Relevado | Introducir otro código |
| Lead archived | Archiving succeeded, or status `CANCELED` | `end.canceled*` | The date | Ir a tus casos |
| Lead `gone` | No seat, or a `401` the Lead cannot recover from | `desk.abandoned*` | Sin acceso | Ir a tus casos |

- Existing copy is unchanged. New words: the stamps and the "Expediente" tab.
- The Lead's archived folder carries the case title on a label, two lines at most; left out when the title is not known.

## 4. Behaviour fixes (found by reading the code, not reproduced yet: write the failing test first)
- **Lead, wrong message after archiving.** `AbandonButton` re-reads the case expecting `CANCELED`, but the API answers `401` for a canceled case, so `Desk` shows "Caso fuera de tu jurisdicción". Show the archived screen from the successful mutation, and from a live `investigation.canceled` event, without waiting for that read. After a reload the reason is unknown again: `gone` is right.
- **Display, finale lost.** `DisplayLive` treats any `401` as gone, even with the case loaded. React Query reads again when the network returns, so 15 minutes after the end the finale can be replaced. Once finished with data loaded, stay on the finale. A reload after that still shows `gone`. A cancel always does.

## 5. Layout and interaction
- **Display:** from 900px text left, ticket right; below, title, ticket, button. The button is the only control and takes focus on arrival, with a brass ring set off from it.
- **Lead:** the sign-in's skeleton. From 820px text left, folder right; below, folder above the text. No page scroll at 375x812.
- **Motion:** the stamp lands once (260ms) and the Display's stub pulls away (420ms); transform and opacity only. Reduced motion: all in place. The page clips the stamp, which starts large.
- **Accessibility:** objects are `aria-hidden`; the title and text keep `role="status"`.
- **TV graphics:** no masks, filters or blend modes on the Display.

## 6. Not included
Detective screens, loading and error panels, and the Lead's solved and unsolved end panels (they keep the grey box).

## 7. Done when
Lint, build, tests and `react-review` pass, `e2e/tv-remote.spec.ts` covers both Display screens, the Lead e2e mock answers `401` after an archive like the API, `noir-theme.md` has entries for both objects, and `npm run screenshots` is refreshed.
