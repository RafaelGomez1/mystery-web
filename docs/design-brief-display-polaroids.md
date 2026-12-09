# Design brief: Display polaroids and pins

Status: proposed (shape). Mockup: `docs/mockups/display/polaroids.html`.

## Job
The Display board is the room's shared picture of the suspects. Today the polaroids look odd and the pins look fake:
- The photo is 4:5 portrait inside a thin, even border, and the bottom strip grows with the name. Long names wrap onto three lines and break inside the word ("BLACKWO / OD"), so every card is a different height.
- The pin is a flat yellow disc sitting across the top edge. It has no needle, its shadow isn't cast in any direction, and it turns with the card.
- The layout assumes every card is `pw × 1.38` tall (`deskLayout.ts`), so cards with long names run past their box and the top row gets cut off at the board edge.

## Direction (decided)
- **Classic Polaroid 600 print.** The card is 88:107 with a square photo. The sides are about 5% of the width, the top about 7.4%, and the bottom strip is fixed at about 23%. Same colour as today (`--c-polaroid`), plus a faint paper grain. The photo edge is slightly inset and has a light gloss.
- **Printed caption stays League Gothic**, as the theme says. The name is fitted to the strip: one line as large as it fits, otherwise two balanced lines that break between words. Floor is 12px. The card height never changes.
- **Brass thumbtack.** A stamped disc with a rolled rim, a low dome, a top-left highlight, a sharp shadow toward the lower right and a slight dimple in the paper. It goes through the top border and overlaps the photo a little; it no longer sits half off the edge. The colours are object colours (like the other desk objects), not new tokens.
- **Light is fixed to the room.** The tack and both card shadows don't rotate. Only the print turns.
- **The print rotates around the tack.** Tilt and hover both pivot on the pin point. On hover the print straightens to about a quarter of its tilt and its shadow deepens; it no longer grows (`scale: 1.05` is dropped). Reduced motion: no transition.

## Scope
Every Display polaroid: the board (`.dk-polaroid`, `.dk-pin`), the focused character view (`.dk-polaroid--static`) and the accusation grid (`.acc-card`). The accusation grid is shared, so the Lead's grid changes too. Untouched: post-its, notebook, phone, Lead dossier cover, Detective photos.

## Builder notes
- `POLAROID_RATIO` becomes 107/88 ≈ 1.216 and is now exact, because the strip is fixed. The clamp in the layout's edge check must include the tack's reach above the print (`pw × 0.075 + tack/2`).
- Name fitting can reuse the measured-fit approach from post-its (`Desk.tsx`), fitting on width only.
- Fit the portrait into the square with `object-fit: cover` and `object-position: 50% 30%`, so the crop keeps faces.
- Keep the photo-missing state (`dk-photo--missing`) inside the square.
- Focus ring: on the print, so it follows the tilt.
- Update `docs/noir-theme.md` (Display objects) and the committed screenshots.

## Open
- At the smallest board size (`MIN_POLAROID_REM` 3.4rem), two lines at the 12px floor may not fit "Grace Whitlock"-length names. Raise the minimum to about 4.5rem, or let names that still don't fit end with an ellipsis (the focused view shows the full name).
