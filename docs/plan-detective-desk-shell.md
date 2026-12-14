# Plan: Detective adopts the Lead desk shell

Agreed in /grill-me on 2026-12-09. Previous plan archived at `docs/plan-lead-evidencias-sala.md`. Mockups approved on 2026-12-09 at 375×812 and 1280×720: `docs/mockups/detective/{evidencias,sospechosos}.html` (state bar at the bottom, H hides it). The Lead's Investigación needs no new mockup: it already has the masthead this plan reuses.

## Decisions

1. **One shared desk shell** for Lead and Detective: rail, top bar, panel frame and the big red-underlined title. Phones keep a bottom tab bar in the same style. Each role supplies its own sections.
2. **Detective sections: Evidencias (default landing) and Sospechosos.** No Investigación section. Rail and phone tab bar have two items. "Personajes" is renamed "Sospechosos".
3. **Stage block** (one component, `role` prop): "Etapa N de M" eyebrow, the stage title (case content, e.g. "The Arrival"), the question, then numbered hint cards. Never a hint total. The Lead's variant keeps its reveal and unlock controls, all hints (revealed ones marked) and the solution once revealed; the Lead's placement in Investigación is unchanged.
4. **Detective placement:** the stage block is the top card of Evidencias, stacked above the documents on laptop and phone.
5. **Hint cards** persist; the newest one is highlighted ("Nueva") and announced to screen readers. Empty state: "Todavía no se ha revelado ninguna pista."
6. **Bug found while grilling:** `CaseView` filtered on `h.revealed`, but the API sends a detective only revealed hints and omits `revealed`, so every hint was dropped. The Detective stage block shows every hint it receives.
7. **No case name for the Detective:** the case title comes from the Lead-only cases list, so the Detective label is just "Etapa N de M".
8. **Documents:** the Detective uses the Lead's `files` variant (stage strips, numbered "Doc NN" tabs, zoom viewer).
9. **Sospechosos:** same behaviour (portrait grid, 2 columns on phone, 4 on laptop, large card on tap, ruled-out marking), reskinned flat to match the shell. No notes, no accusing.
10. **New dot** moves from the old Case tab to Evidencias (a stage unlocked or a hint revealed while Sospechosos is in front; never on laptop where the rail shows both and the stage block is on Evidencias only when it is open).
11. **Top bar:** KULPRITS left; "Detective <name>" and the connection lamp right. No "N en la mesa", no account footer, no leave button.
12. **Ended and outcome screens:** content unchanged. The finished screen uses the shell frame without the rail; the outcome sheet stays a modal.
13. **Out of scope:** TV, Display, Lead panels, API.
