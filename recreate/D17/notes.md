# D17 (workshop, 12 slides): hand recreation notes

Recreated 7 slides (s-01, 03, 04, 06, 08, 10, 11) in `D17.opf.json` (written by `gen.py` in this folder, which keeps the overlay coordinates readable; the deck is the deliverable) with the published OPF 0.37.0. Renders `render/s-1..7.png` (source order), side-by-sides `compare/s-NN.png`, PPTX `D17.pptx` (report `pptx-report.json`), grades `grades.json`.

Result: recreated **0 exact, 6 close, 1 not possible** (s-04). Predicted for the other 5: **0 exact, 4 close, 1 not possible** (s-09).

## Fonts and colors

- Original (measured, `out/D17.fonts`): a rounded humanist sans Bold for titles, a neo-grotesque sans Regular/Medium/SemiBold for body, a rounded geometric sans Bold for labels and numbers.
- Used: Figtree (headings), Work Sans (body), Poppins (labels, numbers, as run `fontFamily`). Figtree is close in weight and width; Work Sans is wider than the original body face; no rounded geometric sans is bundled, so Poppins stands in.
- Colors (measured): canvas #F8F4EA, ink #252A34, muted #6B6B6B, pink #F4A9BE, yellow #FFD36F, green #90D9BD, blue #91C8F4, purple #C3A7EA, orange #FFB98A; pastel cards #F6DDDC #FAEAC4 #D7EBDC #D8E6ED #E7DCEA; dark slide #303238; table header #91C8F4, rows #FFFDF8. Custom scheme record `workshop-pastel` plus roles on `design.colorScheme`.
- Pictures: the original's hand-drawn illustrations are pictures with transparency; stand-ins are soft pastel blob PNGs (`assets/`, from `tools/d1617_assets.py`) or preset shapes where a picture cannot be placed.

## What worked well (seen)

- A **custom layout record** in `catalogs.custom.layouts` (`cover-centered`, anchor middle) gave the centered title slide in five lines.
- Tag (eyebrow) accepts runs: `bold: false` and a muted color reproduced the plain gray eyebrow.
- **Tables**: styled header and body cells (fill, padding, left/right borders) on a dark variant slide reproduced s-11 almost exactly; native `a:tbl` in PPTX.
- **Overlay shapes anchored to chart points** (`at.point`) placed the numbered markers and names on the matrix (s-10) and follow the data.
- Preset shapes cover the drawn look: `arc` with a 24 px round-capped stroke for the rings, `foldedCorner`, `star5`, dashed ellipses. All native in PPTX (no pictures).

## Gaps (cause, slide)

1. **No horizontal text alignment on shapes and overlay shapes** (F; s-06, s-08, s-10, s-03). Every shape paragraph is centered (`algn="ctr"` in the PPTX). Left-aligned card text and labels beside bars cannot be drawn with shapes.
2. **No fill per card/group** (F; s-04, s-08): five cards in five pastel colors are not sayable except as shape blocks (whose text then centers) or back-layer overlays at fixed positions.
3. **Icon cards drop their icons** (R; s-04): groups of icon + label + description reported `opf/icon-dropped` for all five even with short text; no card surface drawn.
4. **Emphasis surface color fixed** (F; s-04): the prompt card is dark, original orange.
5. **No picture on an overlay shape / free picture placement** (F; s-01, s-11, also s-02, s-05, s-07, s-09, s-12 by prediction): corner and edge-overlapping illustrations are the deck's signature and cannot be placed.
6. **Readability floor for overlay text** (R/policy; s-03, s-06, s-10): small 11 pt captions (the original's size) are reported as `opf/text-overflow` and wrap with very loose line spacing in fixed boxes.
7. **Scatter axes cannot be hidden, no minor grid, no axis arrows, no x reference line** (F; s-10).
8. **No diagram for linked rings / alternating labels** (F; s-03): only possible as drawn arcs (382 pretty-printed lines).
9. Shape blocks size to their preset proportion or `aspectRatio`, not the cell (R; s-08), so cards came out narrower than their column.

## Predicted grades for slides not recreated

- s-02 (blue slide; eyebrow and title over an illustration on the left; four white cards with A-D circle badges on the right): **close**: lettered `items` with descriptions on a variant slide; per-card white surface via surface override; illustration bleeding off the bottom-left corner is a placement image (OK) but its overlap of the blob is not sayable.
- s-05 (purple picture band left, numbered list with small yellow circled numbers right): **close**: image `placement` start plus `items` with `numbering`; circled number markers not a style (F).
- s-07 (purple slide, centered title, white speech-bubble card with a big centered question and colored quote marks): **close**: a `wedgeRectCallout` shape block with centered run text (centering is the default here) and colored runs; the tail position and large card size need `adjust` and an overlay.
- s-09 (winding dashed road with five stops, each a colored circle with an icon and a label, plus an illustration): **not possible**: the road can be a custom `path`, but icons cannot sit on overlay shapes, labels cannot be left-aligned and the illustration cannot be placed.
- s-12 (yellow slide with blobs; title left; three white cards stacked on the right, bleeding off the right edge): **close**: shape blocks or groups on a surface override; cards bleeding off the edge need overlays (fixed positions) and left-aligned text (F for shapes).
