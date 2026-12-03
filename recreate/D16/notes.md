# D16 (classic VC pitch outline, 11 slides): hand recreation notes

Recreated 7 slides (s-01, 02, 05, 06, 08, 09, 10) in `D16.opf.json` with the published OPF 0.37.0. Renders in `render/s-1..7.png` (source order), side-by-sides in `compare/s-NN.png`, PPTX in `D16.pptx` (report `pptx-report.json`), grades in `grades.json`.

Result: recreated **0 exact, 7 close, 0 not possible**. Predicted for the other 4: **0 exact, 4 close, 0 not possible**.

## Fonts and colors

- Original (measured, `out/D16.fonts`): a modern serif in Medium/Regular/Bold for titles and body, a neo-grotesque sans (Medium) for a few small labels (eyebrow on the cover, team roles).
- Used: Lora (headings and body; bundled serif closest in color and x-height), Source Sans 3 as the accent family. Lora is a little wider and more calligraphic than the original serif.
- Colors (measured with `tools/d1617_px.py`): canvas #EFF5EF, mint card #B4E8CE, bright green #0CE0A6, deep green #0B3621 / #002E10, mid green #3B9C52, dark green #005527, yellow #E2B41B, chart panel #D8E6DC, dark slide gradient #002E10 to #0A8465. Put in a custom color-scheme record (`catalogs.custom.colorSchemes.forest-mint`) with the roles (background, surface, text) on `design.colorScheme`.
- Pictures: neutral graded placeholders made by `tools/d1617_assets.py` (cover landscape 16:9 dark, tall dusk strip, three square portrait stand-ins).

## What worked well (seen)

- Picture cover with a dark appearance and a chosen scrim; title placement at bottom start.
- Gradient backgrounds per slide (light mint fade, dark green diagonal) with `appearance`.
- `titlePosition: "start"` gives the title-beside-content slides (s-09, s-10) directly.
- Scatter chart plus overlay labels anchored to chart points with `at.point` follows the data; quadrant labels placed by fractions.
- Native PPTX for everything: scatter, bar and doughnut charts as native charts, pictures with ellipse geometry, shapes and gradients native. No picture fallbacks.
- Per-slide override of the scheme (`{"id": "forest-mint", "surface": "#B4E8CE"}`) set the card color on s-02.

## Gaps (cause, slide)

1. **No fill per block/card** (F; s-02, s-05, s-08, s-10). Only one emphasis card per slide, its color fixed by the scheme; other tinted panels need back-layer overlay rectangles at fixed slide fractions that do not follow composition.
2. **Bar colors by category** (F; s-08, s-10). `chart.colors` is per series; one color per bar needed a stacked-bar of one-value series.
3. **Chart colors forced to 3:1 against the slide background** even when the chart sits on a panel (R; s-08, s-10): yellow became olive, white ring became gray in a first try.
4. **No bubble chart; no quadrant/reference lines on scatter** (F; s-06). Marker size cannot carry a value; `referenceLines` on scatter is an error.
5. **Title display size** (F; s-01, s-10). Title runs' `fontSize` is ignored; big stacked titles come out about 60 to 75% of the original.
6. **Icons dropped from group cards** (R; s-02) and an icon badge cannot straddle a card edge (F).
7. **Team portrait circles** (R; s-09): `shape: ellipse` ignored with `portrait: top`; `avatar` gives circles that are too small.
8. **Slide-level colorScheme object without `id` replaces the deck scheme** instead of overriding it (seen on s-08 first try: background went #F0F0F0 and accents changed). With `id` it merges. Easy to trip over; inferred to be the intended rule, but the error is silent.
9. Overlay text below the 16 px floor is drawn as written but reported as `opf/text-overflow` (s-06 quadrant labels).
10. **Custom color-scheme record rejects role keys** (background, surface, text): `catalogs.custom.colorSchemes.x` with roles fails the schema with only "must NOT be valid", so roles must go on the design object.

## Predicted grades for slides not recreated

- s-03 (title, lettered list A-D with circle markers, two stacked photos bleeding right): **close**: `items` with `numbering: alpha-upper` and an image `placement` end; two stacked pictures in one bled band need a group, letter markers in filled circles not a numbering style (F).
- s-04 (dark slide, large "Why Now?" title beside three mint cards with numbered circles on their left edge): **close**: `titlePosition: start`, variant dark, surface override; numbered badge straddling the card edge not sayable (F).
- s-07 (numbered list with circle markers beside a picture bleeding to the right edge): **close**: `image-beside`/placement end works; circled number markers and serif sizes differ.
- s-11 (picture left half, dark green gradient panel right with eyebrow, title, subheads and bold lead-in bullets): **close**: image `placement` start plus slide gradient background; bold lead-ins as runs work; panel gradient only as slide background (fine here).
